/**
 * Invitaciones de profesionales (Fase 8, CLAUDE.md §5.8). Requieren conexión: son RPC que
 * validan en Postgres (solo el dueño invita o desactiva; solo el invitado responde).
 * `invitar_profesional` responde lo mismo exista o no el correo: la app nunca revela usuarios.
 * Toda invitación es como agrónomo: la RPC ya no recibe un rol en el predio.
 */
import { getSupabase } from '@/services/supabase';
import type { RolEnPredio } from '@/types/fase8';

export type ResultadoRpc = { ok: true } | { ok: false; mensaje: string };

export interface InvitacionRecibida {
  asignacion_id: string;
  predio_id: string;
  predio_nombre: string;
  dueno_nombre: string | null;
  rol_en_predio: RolEnPredio;
  invitado_at: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function resultado(error: { message: string } | null): ResultadoRpc {
  return error === null ? { ok: true } : { ok: false, mensaje: error.message };
}

export function validarCorreo(email: string): string | null {
  const e = email.trim();
  return EMAIL.test(e) && e.length <= 254 ? null : 'Ingresa un correo válido.';
}

/** Invita a un agrónomo al predio por correo (requiere conexión). */
export async function invitarProfesional(predioId: string, email: string): Promise<ResultadoRpc> {
  const { error } = await getSupabase().rpc('invitar_profesional', {
    p_predio_id: predioId,
    p_email: email.trim().toLowerCase(),
  });
  return resultado(error);
}

export async function desactivarProfesional(asignacionId: string): Promise<ResultadoRpc> {
  const { error } = await getSupabase().rpc('desactivar_profesional', { p_asignacion_id: asignacionId });
  return resultado(error);
}

export async function responderInvitacion(asignacionId: string, acepta: boolean): Promise<ResultadoRpc> {
  const { error } = await getSupabase().rpc('responder_invitacion', {
    p_asignacion_id: asignacionId,
    p_acepta: acepta,
  });
  return resultado(error);
}

export async function misInvitaciones(): Promise<
  { ok: true; datos: InvitacionRecibida[] } | { ok: false; mensaje: string }
> {
  const { data, error } = await getSupabase().rpc('mis_invitaciones');
  if (error !== null) return { ok: false, mensaje: error.message };
  return { ok: true, datos: data as InvitacionRecibida[] };
}
