/** Traduce errores de Supabase Auth a mensajes en español para el usuario. */
import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

export function mensajeErrorAuth(error: unknown): string {
  if (isAuthRetryableFetchError(error)) {
    return 'No hay conexión con el servidor. El primer inicio de sesión requiere internet.';
  }
  if (isAuthApiError(error)) {
    switch (error.code) {
      case 'invalid_credentials':
        return 'Correo o contraseña incorrectos.';
      case 'email_not_confirmed':
        return 'Debes confirmar tu correo antes de iniciar sesión.';
      case 'user_already_exists':
      case 'email_exists':
        return 'Ya existe una cuenta con ese correo.';
      case 'otp_expired':
        return 'El código no es válido o expiró. Solicita uno nuevo.';
      case 'same_password':
        return 'La nueva contraseña debe ser distinta de la anterior.';
      case 'weak_password':
        return 'La contraseña es demasiado débil.';
      case 'over_request_rate_limit':
      case 'over_email_send_rate_limit':
        return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
      case 'signup_disabled':
        return 'El registro de nuevas cuentas está deshabilitado.';
      default:
        return error.message;
    }
  }
  return error instanceof Error ? error.message : 'Error desconocido de autenticación.';
}

/**
 * Resultado de `auth.signOut({ scope: 'local' })`. supabase-js borra la sesión del dispositivo
 * ANTES de pedir al servidor que revoque el refresh token, así que un error de red solo
 * significa que la revocación no llegó: la sesión local ya está cerrada y debe informarse como
 * éxito (QA fase 5, hallazgo 8). El refresh token sigue válido en el servidor hasta que expire.
 */
export function resultadoCierreLocal(error: unknown): { ok: true } | { ok: false; message: string } {
  if (error === null || error === undefined || isAuthRetryableFetchError(error)) return { ok: true };
  return { ok: false, message: mensajeErrorAuth(error) };
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;

export function validarCredenciales(email: string, password: string): string | null {
  if (!EMAIL_PATTERN.test(email.trim())) return 'Ingresa un correo válido.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}
