/** Formato de fechas para la UI (es-CL). Devuelve el texto original si no es una fecha válida. */

export function formatearFecha(iso: string | null): string {
  if (iso === null) return 'sin fecha';
  // `YYYY-MM-DD` se interpreta como fecha local, no UTC, para no correr un día.
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return Number.isNaN(fecha.getTime()) ? iso : fecha.toLocaleDateString('es-CL');
}

export function formatearFechaHora(iso: string): string {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime())
    ? iso
    : fecha.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });
}
