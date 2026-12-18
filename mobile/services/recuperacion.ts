/**
 * Recuperación de contraseña con un código numérico enviado por correo (requiere red).
 * Su largo depende de «Email OTP Length» en Supabase (6 a 10 dígitos): la app acepta todo ese
 * rango para no romperse si se cambia el ajuste. La plantilla «Reset
 * Password» de Supabase debe incluir `{{ .Token }}` para que el correo traiga el código.
 *
 * `verifyOtp` abre una sesión: `useAuth` la mantiene en pausa (no entra a la app) hasta que
 * `updateUser` cambia la contraseña.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { mensajeErrorAuth } from '@/services/authErrors';

export type ClienteAuthRecuperacion = Pick<SupabaseClient['auth'], 'resetPasswordForEmail' | 'verifyOtp' | 'updateUser'>;

export type ResultadoRecuperacion = { ok: true } | { ok: false; message: string };

export const LARGO_CODIGO_MIN = 6;
export const LARGO_CODIGO_MAX = 10;
const PATRON_CODIGO = new RegExp(`^\\d{${LARGO_CODIGO_MIN},${LARGO_CODIGO_MAX}}$`);

export function codigoValido(codigo: string): boolean {
  return PATRON_CODIGO.test(codigo);
}

/** Deja solo dígitos (pegar «123 456» o con guiones) y corta en el máximo de Supabase. */
export function normalizarCodigo(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, LARGO_CODIGO_MAX);
}

async function ejecutar(accion: () => Promise<{ error: unknown }>): Promise<ResultadoRecuperacion> {
  try {
    const { error } = await accion();
    return error === null || error === undefined ? { ok: true } : { ok: false, message: mensajeErrorAuth(error) };
  } catch (error) {
    return { ok: false, message: mensajeErrorAuth(error) };
  }
}

/** Supabase responde igual exista o no la cuenta (no revela usuarios). */
export function solicitarCodigo(auth: ClienteAuthRecuperacion, email: string): Promise<ResultadoRecuperacion> {
  return ejecutar(() => auth.resetPasswordForEmail(email.trim()));
}

export function verificarCodigo(
  auth: ClienteAuthRecuperacion,
  email: string,
  codigo: string,
): Promise<ResultadoRecuperacion> {
  return ejecutar(() => auth.verifyOtp({ email: email.trim(), token: codigo, type: 'recovery' }));
}

export function cambiarContrasena(auth: ClienteAuthRecuperacion, password: string): Promise<ResultadoRecuperacion> {
  return ejecutar(() => auth.updateUser({ password }));
}
