/** Validación pura del formulario de tratamientos fitosanitarios. */
import type { TratamientoInput, Validacion } from '@/types/forms';
import { MAX_NOTAS, esFechaValida, hoyIso, textoOpcional } from '@/services/validation';

export const MAX_PRODUCTO = 200;
export const MAX_DOSIS = 100;

export interface TratamientoForm {
  observacion_id: string | null;
  producto: string;
  ingrediente: string;
  dosis: string;
  fecha: string;
  notas: string;
}

export function validarTratamiento(
  form: TratamientoForm,
  observacionesDelPredio: readonly string[],
  hoy: string = hoyIso(),
): Validacion<TratamientoInput> {
  const errores: Record<string, string> = {};

  const producto = form.producto.trim();
  if (producto === '') errores.producto = 'Ingresa el producto aplicado.';
  else if (producto.length > MAX_PRODUCTO) errores.producto = `Máximo ${MAX_PRODUCTO} caracteres.`;

  const ingrediente = textoOpcional(form.ingrediente);
  if (ingrediente !== null && ingrediente.length > MAX_PRODUCTO) {
    errores.ingrediente = `Máximo ${MAX_PRODUCTO} caracteres.`;
  }

  const dosis = textoOpcional(form.dosis);
  if (dosis !== null && dosis.length > MAX_DOSIS) errores.dosis = `Máximo ${MAX_DOSIS} caracteres.`;

  const fecha = form.fecha.trim();
  if (fecha === '') errores.fecha = 'Ingresa la fecha de aplicación.';
  else if (!esFechaValida(fecha)) errores.fecha = 'Usa el formato AAAA-MM-DD.';
  else if (fecha > hoy) errores.fecha = 'La fecha de aplicación no puede ser futura.';

  const notas = textoOpcional(form.notas);
  if (notas !== null && notas.length > MAX_NOTAS) errores.notas = `Máximo ${MAX_NOTAS} caracteres.`;

  if (form.observacion_id !== null && !observacionesDelPredio.includes(form.observacion_id)) {
    errores.observacion = 'La observación no pertenece a este predio.';
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return {
    ok: true,
    value: {
      observacion_id: form.observacion_id,
      producto,
      ingrediente_activo_snap: ingrediente,
      dosis,
      fecha_aplicacion: fecha,
      notas,
    },
  };
}
