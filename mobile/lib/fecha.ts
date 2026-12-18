/**
 * Fechas de calendario (sin hora) para `DatePickerField`. Se trabaja con los componentes
 * LOCALES del `Date` (año, mes, día) y no con UTC: así una fecha elegida en Chile (UTC−3/−4)
 * no se corre un día al convertirla a ISO.
 */
const ISO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

const dos = (n: number): string => String(n).padStart(2, '0');

/** `YYYY-MM-DD` válido (existe ese día en el calendario) → `Date` local a mediodía; si no, null. */
export function isoAFechaLocal(iso: string | null | undefined): Date | null {
  const m = iso === null || iso === undefined ? null : ISO_FECHA.exec(iso);
  if (m === null) return null;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // Mediodía: lejos de la medianoche, ningún cambio de horario lo mueve de día.
  const fecha = new Date(anio, mes - 1, dia, 12);
  const existe = fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
  return existe ? fecha : null;
}

/** `Date` → `YYYY-MM-DD` con el día local del teléfono. */
export function fechaLocalAIso(fecha: Date): string {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

/** `YYYY-MM-DD` → `DD/MM/YYYY` para mostrar; cadena vacía si no es una fecha válida. */
export function formatearDDMMYYYY(iso: string | null | undefined): string {
  const fecha = isoAFechaLocal(iso);
  return fecha === null ? '' : `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
}

export function hoyIso(): string {
  return fechaLocalAIso(new Date());
}
