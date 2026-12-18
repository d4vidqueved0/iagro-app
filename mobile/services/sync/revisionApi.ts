/**
 * Cliente de los endpoints de revisión profesional de FastAPI (Fase 8):
 * `POST /v1/observaciones/{id}/dictamen`, `POST /v1/tratamientos/prescripciones` y
 * `POST /v1/tratamientos/{id}/anulacion`, más la alerta de roya a predios cercanos
 * (`POST /v1/observaciones/{id}/alerta-roya` y `POST /v1/alertas-roya/{id}/anulacion`).
 * Envía el JWT del usuario; FastAPI valida el rol y la RPC de Postgres lo revalida.
 * Devuelve `RemoteResult` para que el motor clasifique el fallo (red, transitorio, permanente).
 */
import type { RemoteResult } from '@/services/sync/types';
import type { PayloadAlertaRoya, PayloadAnulacionAlerta } from '@/types/alertaRoya';
import type { PayloadAnulacion, PayloadDictamen, PayloadPrescripcion } from '@/types/fase8';

/** Render duerme tras 15 min sin tráfico y tarda ~1 min en despertar (ver TIMEOUT_INFERENCIA_MS). */
export const TIMEOUT_REVISION_MS = 90_000;

export interface RevisionApiDeps {
  baseUrl: string;
  obtenerToken: (forzarRefresco: boolean) => Promise<string | null>;
  fetch: typeof fetch;
  timeoutMs?: number;
  problemaConfig?: string | null;
}

export interface RevisionApi {
  dictaminar(p: PayloadDictamen): Promise<RemoteResult>;
  prescribir(p: PayloadPrescripcion): Promise<RemoteResult>;
  anular(p: PayloadAnulacion): Promise<RemoteResult>;
  emitirAlertaRoya(p: PayloadAlertaRoya): Promise<RemoteResult>;
  anularAlertaRoya(p: PayloadAnulacionAlerta): Promise<RemoteResult>;
}

async function detalle(r: Response): Promise<string> {
  try {
    const body: unknown = await r.json();
    if (typeof body === 'object' && body !== null && 'detail' in body) {
      const d = (body as { detail: unknown }).detail;
      if (typeof d === 'string') return d;
    }
  } catch {
    // Cuerpo vacío o no JSON.
  }
  return `Respuesta HTTP ${r.status}`;
}

export function crearRevisionApi(deps: RevisionApiDeps): RevisionApi {
  const base = deps.baseUrl.replace(/\/+$/, '');

  async function intentar(ruta: string, cuerpo: object, token: string): Promise<Response> {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), deps.timeoutMs ?? TIMEOUT_REVISION_MS);
    try {
      return await deps.fetch(`${base}${ruta}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
        signal: control.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function post(ruta: string, cuerpo: object): Promise<RemoteResult> {
    if (deps.problemaConfig) return { ok: false, status: 503, mensaje: deps.problemaConfig, codigo: 'config' };
    let token = await deps.obtenerToken(false);
    if (token === null) return { ok: false, status: 401, mensaje: 'No hay sesión activa' };
    try {
      let r = await intentar(ruta, cuerpo, token);
      if (r.status === 401) {
        // Token vencido entre la comprobación y el envío: un reintento con sesión renovada.
        token = await deps.obtenerToken(true);
        if (token === null) return { ok: false, status: 401, mensaje: 'No se pudo renovar la sesión' };
        r = await intentar(ruta, cuerpo, token);
      }
      if (r.status === 200 || r.status === 201) return { ok: true };
      return { ok: false, status: r.status, mensaje: await detalle(r), codigo: 'api' };
    } catch (error) {
      const abortado = error instanceof Error && error.name === 'AbortError';
      // Sin respuesta: se trata como falta de red (no consume intentos); el reintento es seguro.
      return {
        ok: false,
        status: abortado ? 408 : null,
        mensaje: abortado
          ? 'El servidor tardó demasiado en responder (puede estar activándose tras un periodo sin uso)'
          : 'Sin conexión con el servidor',
      };
    }
  }

  return {
    dictaminar: (p) =>
      post(`/v1/observaciones/${encodeURIComponent(p.observacion_id)}/dictamen`, {
        estado_revision: p.estado_revision,
        comentario_agronomo: p.comentario_agronomo,
      }),
    prescribir: (p) =>
      post('/v1/tratamientos/prescripciones', {
        id: p.id,
        observacion_id: p.observacion_id,
        plaguicida_sag_id: p.plaguicida_sag_id,
        dosis_prescrita: p.dosis_prescrita,
        notas: p.notas,
      }),
    anular: (p) =>
      post(`/v1/tratamientos/${encodeURIComponent(p.tratamiento_id)}/anulacion`, { motivo: p.motivo }),
    emitirAlertaRoya: (p) =>
      post(`/v1/observaciones/${encodeURIComponent(p.observacion_id)}/alerta-roya`, {
        alerta_id: p.id,
        radio_km: p.radio_km,
      }),
    anularAlertaRoya: (p) => post(`/v1/alertas-roya/${encodeURIComponent(p.alerta_id)}/anulacion`, {}),
  };
}
