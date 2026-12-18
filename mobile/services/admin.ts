/**
 * Administración de solicitudes de agrónomo (IAgro, CLAUDE.md §5.8). Requieren conexión: son RPC
 * `SECURITY DEFINER` que verifican en Postgres que `auth.uid()` tenga `perfiles.rol = 'admin'`.
 * La app nunca cambia `perfiles.rol` por UPDATE directo.
 */
import type { ResultadoRpc } from '@/services/profesionales';
import { getSupabase } from '@/services/supabase';
import type { SolicitudAgronomoPendiente } from '@/types/fase8';

/** Largo máximo del motivo de rechazo (mismo límite que el CHECK de Supabase). */
export const MAX_MOTIVO_RECHAZO = 500;

export type ResultadoSolicitudes =
  | { ok: true; datos: SolicitudAgronomoPendiente[] }
  | { ok: false; mensaje: string };

/** Solicitudes pendientes (más antiguas primero). Falla con 42501 si el usuario no es admin. */
export async function listarSolicitudesAgronomos(): Promise<ResultadoSolicitudes> {
  const { data, error } = await getSupabase().rpc('listar_solicitudes_agronomos');
  if (error !== null) return { ok: false, mensaje: error.message };
  return { ok: true, datos: (data ?? []) as SolicitudAgronomoPendiente[] };
}

/** Motivo recortado; vacío → `null` (la RPC repite la misma normalización). */
export function normalizarMotivo(motivo: string | null | undefined): string | null {
  const m = (motivo ?? '').trim();
  return m === '' ? null : m.slice(0, MAX_MOTIVO_RECHAZO);
}

/** Aprueba (otorga el rol agrónomo) o rechaza, con motivo opcional, una solicitud pendiente. */
export async function resolverSolicitudAgronomo(
  usuarioId: string,
  aprobar: boolean,
  motivo?: string | null,
): Promise<ResultadoRpc> {
  const m = aprobar ? null : normalizarMotivo(motivo);
  const { error } = await getSupabase().rpc('resolver_solicitud_agronomo', {
    p_usuario_id: usuarioId,
    p_aprobar: aprobar,
    ...(m !== null ? { p_motivo: m } : {}),
  });
  return error === null ? { ok: true } : { ok: false, mensaje: error.message };
}
