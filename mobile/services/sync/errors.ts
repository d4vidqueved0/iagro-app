/**
 * Clasificación de errores de envío y espera exponencial.
 * - `red`: sin conexión (status 0/nulo) → se detiene la ejecución, nada se marca.
 * - `transitorio`: 5xx, 408, 429, 401 → se reintenta con espera.
 * - `permanente`: 400, 403 (RLS), 404, 409, 422, restricciones → requiere revisión.
 */
import type { RemoteResult } from '@/services/sync/types';

export type TipoFallo = 'red' | 'transitorio' | 'permanente';

const TRANSITORIOS = new Set([401, 408, 425, 429]);
export const ESPERA_BASE_MS = 30_000;
export const ESPERA_MAX_MS = 3_600_000;

export function clasificar(r: Extract<RemoteResult, { ok: false }>): TipoFallo {
  if (r.status === null || r.status === 0) return 'red';
  if (r.status >= 500 || TRANSITORIOS.has(r.status)) return 'transitorio';
  return 'permanente';
}

/** 30 s, 1 min, 2 min, … hasta 1 h. `intentos` es el número de fallos ya acumulados (≥ 1). */
export function esperaMs(intentos: number): number {
  const exp = Math.max(0, intentos - 1);
  return Math.min(ESPERA_BASE_MS * 2 ** Math.min(exp, 20), ESPERA_MAX_MS);
}

export function describir(r: Extract<RemoteResult, { ok: false }>): string {
  const status = r.status !== null && r.status !== 0 ? `HTTP ${r.status}` : 'sin conexión';
  const codigo = r.codigo ? ` [${r.codigo}]` : '';
  return `${status}${codigo}: ${r.mensaje}`.slice(0, 500);
}
