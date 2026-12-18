/**
 * Operaciones offline de la Fase 8 (CLAUDE.md §5.8). Cada una valida localmente lo mismo que
 * el servidor para avisar de inmediato, aplica el cambio en la réplica y lo encola en la misma
 * transacción. El servidor revalida todo al sincronizar (rol, vigencia SAG, estados).
 *
 * La prescripción guarda una copia PRELIMINAR de la etiqueta desde el catálogo local; la copia
 * fija definitiva la hace el servidor y llega con la descarga.
 */
import { randomUUID } from 'expo-crypto';

import { rolEnPredio } from '@/db/repositories/acceso';
import { getPlaguicida } from '@/db/repositories/catalogo';
import { enqueue } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import type {
  EstadoDictamen,
  PayloadAplicacion,
  PayloadDictamen,
  PayloadPrescripcion,
} from '@/types/fase8';
import type { ObservacionLocal, TratamientoLocal } from '@/types/local';

export class OperacionRechazadaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'OperacionRechazadaError';
  }
}

const limpio = (v: string | null | undefined): string | null => {
  const t = (v ?? '').trim();
  return t === '' ? null : t;
};

/** Fecha local AAAA-MM-DD (Chile): la aplicación no puede ser futura. */
export function hoyLocal(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function observacionDeAgronomo(
  txn: TxDatabase,
  userId: string,
  observacionId: string,
): Promise<ObservacionLocal> {
  const obs = await txn.getFirstAsync<ObservacionLocal>(
    'SELECT * FROM observaciones WHERE id = ?;',
    observacionId,
  );
  const rol = obs === null ? null : await rolEnPredio(txn, userId, obs.predio_id);
  if (obs === null || rol === null) throw new OperacionRechazadaError('Observación no encontrada.');
  if (rol !== 'agronomo') {
    throw new OperacionRechazadaError('Solo un agrónomo asignado al predio puede hacer esto.');
  }
  return obs;
}

export async function dictaminarLocal(
  db: TxDatabase,
  userId: string,
  observacionId: string,
  estado: EstadoDictamen,
  comentario: string | null,
  now: Date = new Date(),
): Promise<void> {
  const texto = limpio(comentario);
  if (estado !== 'aceptada' && texto === null) {
    throw new OperacionRechazadaError('El comentario es obligatorio para este dictamen.');
  }
  if (texto !== null && texto.length > 2000) {
    throw new OperacionRechazadaError('El comentario supera los 2000 caracteres.');
  }
  await runInTransaction(db, async (txn) => {
    const obs = await observacionDeAgronomo(txn, userId, observacionId);
    if (obs.estado_revision === 'aceptada' && estado !== 'aceptada') {
      const vigentes = await txn.getFirstAsync<{ n: number }>(
        "SELECT count(*) AS n FROM tratamientos WHERE observacion_id = ? AND estado IN ('prescrito', 'aplicado');",
        observacionId,
      );
      if ((vigentes?.n ?? 0) > 0) {
        throw new OperacionRechazadaError(
          'La observación tiene tratamientos prescritos; anúlelos antes de cambiar el dictamen.',
        );
      }
    }
    await txn.runAsync(
      `UPDATE observaciones SET estado_revision = ?, comentario_agronomo = ?, revisado_por = ?,
         fecha_revision = ?
       WHERE id = ?;`,
      estado,
      texto,
      userId,
      now.toISOString(),
      observacionId,
    );
    if (obs.estado_revision === 'aceptada' && estado !== 'aceptada') {
      // El servidor anula las alertas de roya de la observación (trigger); localmente se retiran
      // las aún no enviadas y se marcan las ya enviadas (la descarga las borra después).
      await txn.runAsync(
        `DELETE FROM sync_queue WHERE entidad IN ('alertas_roya', 'anulaciones_alerta') AND estado <> 'en_proceso'
           AND entidad_id IN (SELECT id FROM alertas_roya WHERE observacion_id = ?);`,
        observacionId,
      );
      await txn.runAsync(
        `DELETE FROM alertas_roya WHERE observacion_id = ? AND sync_status <> 'synced'
           AND id NOT IN (SELECT entidad_id FROM sync_queue);`,
        observacionId,
      );
      await txn.runAsync(
        'UPDATE alertas_roya SET anulada_at = ? WHERE observacion_id = ? AND anulada_at IS NULL;',
        now.toISOString(),
        observacionId,
      );
    }
    const payload: PayloadDictamen = {
      observacion_id: observacionId,
      estado_revision: estado,
      comentario_agronomo: texto,
    };
    await enqueue(txn, 'dictamenes', observacionId, 'upsert', { ...payload });
  });
}

export interface PrescripcionInput {
  observacion_id: string;
  plaguicida_sag_id: string;
  dosis_prescrita: string;
  notas: string | null;
}

export async function prescribirLocal(
  db: TxDatabase,
  userId: string,
  input: PrescripcionInput,
  now: Date = new Date(),
): Promise<string> {
  const dosis = limpio(input.dosis_prescrita);
  const notas = limpio(input.notas);
  if (dosis === null || dosis.length > 200) {
    throw new OperacionRechazadaError('La dosis prescrita es obligatoria (máximo 200 caracteres).');
  }
  if (notas !== null && notas.length > 2000) {
    throw new OperacionRechazadaError('Las notas superan los 2000 caracteres.');
  }
  const id = randomUUID();
  await runInTransaction(db, async (txn) => {
    const obs = await observacionDeAgronomo(txn, userId, input.observacion_id);
    // La IA nunca autoriza: solo el dictamen 'aceptada' habilita la prescripción.
    if (obs.estado_revision !== 'aceptada') {
      throw new OperacionRechazadaError('Solo se prescribe sobre observaciones aceptadas por un agrónomo.');
    }
    const prod = await getPlaguicida(txn, input.plaguicida_sag_id);
    if (prod === null) throw new OperacionRechazadaError('Producto no encontrado en el catálogo SAG.');
    if (prod.estado_vigencia !== 'vigente') {
      throw new OperacionRechazadaError(`El producto ${prod.numero_registro_sag} no está vigente.`);
    }
    if (!prod.cultivo_autorizado.includes('trigo')) {
      throw new OperacionRechazadaError(`El producto ${prod.numero_registro_sag} no está autorizado para trigo.`);
    }
    await txn.runAsync(
      `INSERT INTO tratamientos (
         id, predio_id, observacion_id, subparcela_id, producto, ingrediente_activo_snap, dosis,
         fecha_aplicacion, notas, estado, agronomo_id, plaguicida_sag_id, fecha_prescripcion, dosis_prescrita,
         numero_registro_sag_snap, nombre_comercial_snap, dosis_etiqueta_snap,
         periodo_carencia_dias_snap, tiempo_reingreso_horas_snap, updated_at
       ) VALUES (?, ?, ?, ?, NULL, ?, NULL, NULL, ?, 'prescrito', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      // Como `prescribir_tratamiento`: la subparcela sale de la observación y producto/dosis no se
      // duplican (están en la copia fija `nombre_comercial_snap` y en `dosis_prescrita`).
      id,
      obs.predio_id,
      obs.id,
      obs.subparcela_id,
      prod.ingrediente_activo,
      notas,
      userId,
      prod.id,
      now.toISOString(),
      dosis,
      prod.numero_registro_sag,
      prod.nombre_comercial,
      prod.dosis_etiqueta,
      prod.periodo_carencia_dias,
      prod.tiempo_reingreso_horas,
      now.toISOString(),
    );
    const payload: PayloadPrescripcion = {
      id,
      observacion_id: obs.id,
      plaguicida_sag_id: prod.id,
      dosis_prescrita: dosis,
      notas,
    };
    await enqueue(txn, 'prescripciones', id, 'upsert', { ...payload });
  });
  return id;
}

export async function registrarAplicacionLocal(
  db: TxDatabase,
  userId: string,
  tratamientoId: string,
  fecha: string,
  notas: string | null,
  now: Date = new Date(),
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoyLocal(now)) {
    throw new OperacionRechazadaError('La fecha de aplicación es obligatoria y no puede ser futura.');
  }
  const texto = limpio(notas);
  await runInTransaction(db, async (txn) => {
    const t = await txn.getFirstAsync<TratamientoLocal>(
      `SELECT t.* FROM tratamientos t JOIN predios p ON p.id = t.predio_id
       WHERE t.id = ? AND p.user_id = ?;`,
      tratamientoId,
      userId,
    );
    if (t === null) throw new OperacionRechazadaError('Solo el dueño del predio registra la aplicación.');
    if (t.estado !== 'prescrito') {
      throw new OperacionRechazadaError('Solo se registra la aplicación de un tratamiento prescrito.');
    }
    if (t.fecha_prescripcion !== null && fecha < hoyLocal(new Date(t.fecha_prescripcion))) {
      throw new OperacionRechazadaError('La aplicación no puede ser anterior a la prescripción.');
    }
    const finCarencia =
      t.periodo_carencia_dias_snap === null ? null : sumarDias(fecha, t.periodo_carencia_dias_snap);
    await txn.runAsync(
      `UPDATE tratamientos SET estado = 'aplicado', fecha_aplicacion = ?, aplicado_por = ?,
         fecha_fin_carencia = ?, notas = coalesce(?, notas), updated_at = ?
       WHERE id = ?;`,
      fecha,
      userId,
      finCarencia,
      texto,
      now.toISOString(),
      tratamientoId,
    );
    const payload: PayloadAplicacion = { tratamiento_id: tratamientoId, fecha_aplicacion: fecha, notas: texto };
    await enqueue(txn, 'aplicaciones', tratamientoId, 'upsert', { ...payload });
  });
}

