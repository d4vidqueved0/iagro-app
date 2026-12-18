/**
 * Entradas de la cola de la Fase 8 (SPEC §2 "Sincronización de descarga"):
 * - `dictamenes` (entidad_id = observación) → FastAPI `POST /v1/observaciones/{id}/dictamen`.
 * - `prescripciones` (entidad_id = tratamiento) → FastAPI `POST /v1/tratamientos/prescripciones`.
 * - `anulaciones` (entidad_id = tratamiento) → FastAPI `POST /v1/tratamientos/{id}/anulacion`.
 * - `aplicaciones` (entidad_id = tratamiento) → RPC `registrar_aplicacion` (dueño).
 * - `alertas_roya` (entidad_id = alerta) → FastAPI `POST /v1/observaciones/{id}/alerta-roya`.
 * - `anulaciones_alerta` (entidad_id = alerta) → FastAPI `POST /v1/alertas-roya/{id}/anulacion`.
 * El servidor revalida todo (rol, vigencia SAG al momento de sincronizar, estados) y la descarga
 * posterior trae la versión confirmada, incluida la copia fija de la etiqueta.
 */
import { PayloadInvalidoError } from '@/services/sync/mappers';
import type { RemoteGateway, RemoteResult } from '@/services/sync/types';
import { esRadioAlerta, type PayloadAlertaRoya, type PayloadAnulacionAlerta } from '@/types/alertaRoya';
import {
  MAX_MOTIVO_ANULACION,
  type PayloadAnulacion,
  type PayloadAplicacion,
  type PayloadDictamen,
  type PayloadPrescripcion,
} from '@/types/fase8';
import { ENTIDADES_COLA_FASE8, type EntidadCola, type EntidadFase8 } from '@/types/local';

export type OperacionFase8 =
  | { entidad: 'dictamenes'; payload: PayloadDictamen }
  | { entidad: 'prescripciones'; payload: PayloadPrescripcion }
  | { entidad: 'anulaciones'; payload: PayloadAnulacion }
  | { entidad: 'aplicaciones'; payload: PayloadAplicacion }
  | { entidad: 'alertas_roya'; payload: PayloadAlertaRoya }
  | { entidad: 'anulaciones_alerta'; payload: PayloadAnulacionAlerta };

const DICTAMENES = new Set(['requiere_antecedentes', 'aceptada', 'rechazada']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function esEntidadFase8(entidad: EntidadCola): entidad is EntidadFase8 {
  return (ENTIDADES_COLA_FASE8 as readonly string[]).includes(entidad);
}

/** Tabla local que refleja el estado de la entrada (`sync_status`). */
export function tablaLocal(entidad: EntidadCola): string {
  if (entidad === 'dictamenes') return 'observaciones';
  if (entidad === 'prescripciones' || entidad === 'anulaciones' || entidad === 'aplicaciones') return 'tratamientos';
  if (entidad === 'alertas_roya' || entidad === 'anulaciones_alerta') return 'alertas_roya';
  return entidad;
}

function uuid(entidad: string, p: Record<string, unknown>, col: string): string {
  const v = p[col];
  if (typeof v !== 'string' || !UUID.test(v)) throw new PayloadInvalidoError(entidad, `${col} inválido`);
  return v;
}

function textoONulo(entidad: string, p: Record<string, unknown>, col: string, max: number): string | null {
  const v = p[col];
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || v.length > max) throw new PayloadInvalidoError(entidad, `${col} inválido`);
  return v;
}

export function parsearFase8(entidad: EntidadFase8, p: Record<string, unknown>): OperacionFase8 {
  switch (entidad) {
    case 'dictamenes': {
      const estado = p.estado_revision;
      if (typeof estado !== 'string' || !DICTAMENES.has(estado)) {
        throw new PayloadInvalidoError(entidad, 'estado_revision inválido');
      }
      return {
        entidad,
        payload: {
          observacion_id: uuid(entidad, p, 'observacion_id'),
          estado_revision: estado as PayloadDictamen['estado_revision'],
          comentario_agronomo: textoONulo(entidad, p, 'comentario_agronomo', 2000),
        },
      };
    }
    case 'prescripciones': {
      const dosis = textoONulo(entidad, p, 'dosis_prescrita', 200);
      if (dosis === null) throw new PayloadInvalidoError(entidad, 'falta dosis_prescrita');
      return {
        entidad,
        payload: {
          id: uuid(entidad, p, 'id'),
          observacion_id: uuid(entidad, p, 'observacion_id'),
          plaguicida_sag_id: uuid(entidad, p, 'plaguicida_sag_id'),
          dosis_prescrita: dosis,
          notas: textoONulo(entidad, p, 'notas', 2000),
        },
      };
    }
    case 'anulaciones': {
      const motivo = textoONulo(entidad, p, 'motivo', MAX_MOTIVO_ANULACION);
      if (motivo === null || motivo.trim() === '') throw new PayloadInvalidoError(entidad, 'falta motivo');
      return { entidad, payload: { tratamiento_id: uuid(entidad, p, 'tratamiento_id'), motivo } };
    }
    case 'aplicaciones': {
      const fecha = p.fecha_aplicacion;
      if (typeof fecha !== 'string' || !FECHA.test(fecha)) {
        throw new PayloadInvalidoError(entidad, 'fecha_aplicacion inválida');
      }
      return {
        entidad,
        payload: {
          tratamiento_id: uuid(entidad, p, 'tratamiento_id'),
          fecha_aplicacion: fecha,
          notas: textoONulo(entidad, p, 'notas', 2000),
        },
      };
    }
    case 'alertas_roya': {
      if (!esRadioAlerta(p.radio_km)) throw new PayloadInvalidoError(entidad, 'radio_km inválido');
      return {
        entidad,
        payload: { id: uuid(entidad, p, 'id'), observacion_id: uuid(entidad, p, 'observacion_id'), radio_km: p.radio_km },
      };
    }
    case 'anulaciones_alerta':
      return { entidad, payload: { alerta_id: uuid(entidad, p, 'alerta_id') } };
  }
}

/**
 * Entradas que deben confirmarse antes: la prescripción espera al dictamen de su observación
 * (misma `entidad_id`), y la anulación y la aplicación, a la prescripción de su tratamiento.
 * La alerta de roya espera al dictamen de su observación y su anulación, a la emisión.
 */
export function dependenciasFase8(op: OperacionFase8): string[] {
  switch (op.entidad) {
    case 'dictamenes':
      return [];
    case 'prescripciones':
      return [op.payload.observacion_id];
    case 'anulaciones':
    case 'aplicaciones':
      return [op.payload.tratamiento_id];
    case 'alertas_roya':
      return [op.payload.observacion_id];
    case 'anulaciones_alerta':
      return [op.payload.alerta_id];
  }
}

export function enviarFase8(remoto: RemoteGateway, op: OperacionFase8): Promise<RemoteResult> {
  switch (op.entidad) {
    case 'dictamenes':
      return remoto.dictaminar(op.payload);
    case 'prescripciones':
      return remoto.prescribir(op.payload);
    case 'anulaciones':
      return remoto.anular(op.payload);
    case 'aplicaciones':
      return remoto.registrarAplicacion(op.payload);
    case 'alertas_roya':
      return remoto.emitirAlertaRoya(op.payload);
    case 'anulaciones_alerta':
      return remoto.anularAlertaRoya(op.payload);
  }
}
