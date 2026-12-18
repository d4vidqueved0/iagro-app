/**
 * Seguridad de una contraseña (registro y recuperación): 4 criterios y un nivel para la barra
 * `PasswordStrengthBar`. Lógica pura, cubierta por `__tests__/seguridadContrasena.test.ts`.
 * El mínimo que se exige para enviar es solo el largo (`MIN_PASSWORD_LENGTH`); los demás
 * criterios orientan, no bloquean.
 */
import { MIN_PASSWORD_LENGTH } from '@/services/authErrors';

export type NivelSeguridad = 'debil' | 'regular' | 'buena' | 'fuerte';

export interface SeguridadContrasena {
  /** Criterios cumplidos, de 0 a 4. */
  cumplidos: number;
  nivel: NivelSeguridad;
  etiqueta: string;
  /** Ayuda con lo que falta, o `null` si cumple todo. */
  pendiente: string | null;
}

interface Criterio {
  cumple: (password: string) => boolean;
  /** Texto de ayuda cuando falta. */
  falta: string;
}

export const CRITERIOS_CONTRASENA: readonly Criterio[] = [
  { cumple: (p) => p.length >= MIN_PASSWORD_LENGTH, falta: `al menos ${MIN_PASSWORD_LENGTH} caracteres` },
  { cumple: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p), falta: 'mayúsculas y minúsculas' },
  { cumple: (p) => /\d/.test(p), falta: 'números' },
  { cumple: (p) => /[^A-Za-z0-9]/.test(p), falta: 'símbolos' },
];

export const ETIQUETA_NIVEL: Record<NivelSeguridad, string> = {
  debil: 'Débil',
  regular: 'Regular',
  buena: 'Buena',
  fuerte: 'Fuerte',
};

export function nivelPorCriterios(cumplidos: number): NivelSeguridad {
  if (cumplidos >= 4) return 'fuerte';
  if (cumplidos === 3) return 'buena';
  if (cumplidos === 2) return 'regular';
  return 'debil';
}

/** «a», «a y b», «a, b y c». */
function enumerar(partes: readonly string[]): string {
  if (partes.length <= 1) return partes.join('');
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

export function evaluarSeguridad(password: string): SeguridadContrasena {
  const faltan = CRITERIOS_CONTRASENA.filter((c) => !c.cumple(password)).map((c) => c.falta);
  const cumplidos = CRITERIOS_CONTRASENA.length - faltan.length;
  const nivel = nivelPorCriterios(cumplidos);
  return {
    cumplidos,
    nivel,
    etiqueta: ETIQUETA_NIVEL[nivel],
    pendiente: faltan.length === 0 ? null : `Usa ${enumerar(faltan)}.`,
  };
}
