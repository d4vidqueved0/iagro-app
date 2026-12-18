/**
 * Validación pura de formularios (sin dependencias nativas, probada en jest).
 * Los textos se recortan y los vacíos se guardan como NULL.
 */
import type {
  Coordenadas,
  ObservacionEdicion,
  ObservacionInput,
  PredioInput,
  Validacion,
} from '@/types/forms';

export const MAX_FOTOS_POR_OBSERVACION = 4;
export const MAX_NOTAS = 2000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function textoOpcional(raw: string): string | null {
  const value = raw.trim();
  return value === '' ? null : value;
}

/** Acepta coma o punto decimal (`12,5` → 12.5). Devuelve `undefined` si no es un número. */
export function parseDecimal(raw: string): number | null | undefined {
  const value = raw.trim().replace(',', '.');
  if (value === '') return null;
  if (!/^\d+(\.\d+)?$/.test(value)) return undefined;
  return Number(value);
}

/** Fecha `YYYY-MM-DD` real (rechaza 2026-02-30). */
export function esFechaValida(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Fecha local de hoy en formato `YYYY-MM-DD`. */
export function hoyIso(now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function coordenadasValidas(c: Coordenadas): boolean {
  return (
    Number.isFinite(c.lat) &&
    Number.isFinite(c.lng) &&
    c.lat >= -90 &&
    c.lat <= 90 &&
    c.lng >= -180 &&
    c.lng <= 180 &&
    (c.precision_m === null || (Number.isFinite(c.precision_m) && c.precision_m >= 0))
  );
}

export interface PredioForm {
  nombre: string;
  superficie: string;
  /** Punto de partida para la forma inicial del límite (alta); no se guarda. */
  ubicacion: Coordenadas | null;
}

export function validarPredio(form: PredioForm): Validacion<PredioInput> {
  const errores: Record<string, string> = {};
  const nombre = form.nombre.trim();
  if (nombre === '') errores.nombre = 'Ingresa un nombre.';
  else if (nombre.length > 200) errores.nombre = 'Máximo 200 caracteres.';

  const superficie = parseDecimal(form.superficie);
  if (superficie === undefined) errores.superficie = 'Usa un número, por ejemplo 12,5.';
  else if (superficie !== null && superficie <= 0) errores.superficie = 'Debe ser mayor que 0.';

  if (form.ubicacion !== null && !coordenadasValidas(form.ubicacion)) {
    errores.ubicacion = 'Coordenadas fuera de rango.';
  }

  if (Object.keys(errores).length > 0 || superficie === undefined) return { ok: false, errores };
  return { ok: true, value: { nombre, superficie_ha: superficie } };
}

/** Edición de una observación existente: mismas reglas que el alta para las notas. */
export function validarEdicionObservacion(
  form: { subparcela_id: string | null; notas: string },
  cantidadFotos: number,
): Validacion<ObservacionEdicion> {
  const errores: Record<string, string> = {};
  const notas = textoOpcional(form.notas);
  if (notas !== null && notas.length > MAX_NOTAS) errores.notas = `Máximo ${MAX_NOTAS} caracteres.`;
  if (notas === null && cantidadFotos === 0) errores.notas = 'Una observación sin fotos necesita una nota.';

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return { ok: true, value: { subparcela_id: form.subparcela_id, notas } };
}

export function validarObservacion(input: ObservacionInput): Validacion<ObservacionInput> {
  const errores: Record<string, string> = {};
  const variedad = input.variedad_trigo_snap === null ? null : textoOpcional(input.variedad_trigo_snap);
  // Ninguna observación queda sin cultivo: sin subparcela, la variedad la elige el usuario.
  if (input.subparcela_id === null && variedad === null) {
    errores.variedad = 'Elige la variedad de trigo sembrada.';
  } else if (variedad !== null && variedad.length > 120) {
    errores.variedad = 'Máximo 120 caracteres.';
  }
  if (input.ubicacion !== null && !coordenadasValidas(input.ubicacion)) {
    errores.ubicacion = 'Coordenadas fuera de rango.';
  }
  const notas = input.notas === null ? null : textoOpcional(input.notas);
  if (notas !== null && notas.length > MAX_NOTAS) errores.notas = `Máximo ${MAX_NOTAS} caracteres.`;
  if (input.fotos.length > MAX_FOTOS_POR_OBSERVACION) {
    errores.fotos = `Máximo ${MAX_FOTOS_POR_OBSERVACION} fotos por observación.`;
  }
  if (notas === null && input.fotos.length === 0) {
    errores.notas = 'Agrega una nota o al menos una foto.';
  }
  // Bloque 3: un control se compara con el diagnóstico inicial; sin foto no hay «después».
  if ((input.seguimiento ?? null) !== null && input.fotos.length === 0) {
    errores.fotos = 'Un control de tratamiento necesita al menos una foto para comparar.';
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return { ok: true, value: { ...input, notas, variedad_trigo_snap: variedad } };
}
