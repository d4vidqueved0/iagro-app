/**
 * Historial de la pestaña Observaciones (Mejoras V3): búsqueda, filtro por estado y agrupado por
 * mes. Lógica pura, sin datos ni UI, probada aparte. La búsqueda ignora mayúsculas y tildes.
 */
import type { ObservacionHistorial } from '@/db/repositories/pestanas';
import { normalizar } from '@/services/filtroTratamientos';

export type FiltroEstadoObservacion = 'todas' | 'en_revision' | 'con_dictamen' | 'por_enviar';

export const ETIQUETA_FILTRO_OBSERVACION: Record<FiltroEstadoObservacion, string> = {
  todas: 'Todas',
  en_revision: 'En revisión',
  con_dictamen: 'Dictamen',
  por_enviar: 'Por enviar',
};

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const;

/** «En revisión» incluye lo que espera antecedentes del agricultor (aún sin dictamen final). */
function cumpleEstado(o: ObservacionHistorial, estado: FiltroEstadoObservacion): boolean {
  switch (estado) {
    case 'todas':
      return true;
    case 'en_revision':
      return o.estado_revision === 'pendiente_revision' || o.estado_revision === 'requiere_antecedentes';
    case 'con_dictamen':
      return o.estado_revision === 'aceptada' || o.estado_revision === 'rechazada';
    case 'por_enviar':
      return o.sync_status !== 'synced';
  }
}

export function filtrarObservaciones(
  lista: readonly ObservacionHistorial[],
  filtro: { texto: string; estado: FiltroEstadoObservacion },
): ObservacionHistorial[] {
  const q = normalizar(filtro.texto);
  return lista.filter(
    (o) =>
      cumpleEstado(o, filtro.estado) &&
      (q === '' || [o.predio_nombre, o.notas, o.subparcela_nombre].some((c) => c != null && normalizar(c).includes(q))),
  );
}

export type FilaHistorial =
  | { tipo: 'mes'; id: string; titulo: string; cantidad: number }
  | { tipo: 'observacion'; id: string; dato: ObservacionHistorial };

/** «Diciembre 2026» según la hora local del teléfono; `null` si la fecha no es válida. */
export function claveMes(iso: string): { id: string; titulo: string } | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const mes = d.getMonth();
  return { id: `${d.getFullYear()}-${String(mes + 1).padStart(2, '0')}`, titulo: `${MESES[mes]} ${d.getFullYear()}` };
}

/** Intercala un encabezado por mes (la lista ya viene de la más reciente a la más antigua). */
export function agruparPorMes(lista: readonly ObservacionHistorial[]): FilaHistorial[] {
  const filas: FilaHistorial[] = [];
  let encabezado: Extract<FilaHistorial, { tipo: 'mes' }> | null = null;
  for (const o of lista) {
    const mes = claveMes(o.fecha_observacion) ?? { id: 'sin-fecha', titulo: 'Sin fecha' };
    if (encabezado === null || encabezado.id !== `mes:${mes.id}`) {
      encabezado = { tipo: 'mes', id: `mes:${mes.id}`, titulo: mes.titulo, cantidad: 0 };
      filas.push(encabezado);
    }
    encabezado.cantidad += 1;
    filas.push({ tipo: 'observacion', id: o.id, dato: o });
  }
  return filas;
}

/** Clave de un dictamen: cambia si el agrónomo emite uno nuevo sobre la misma observación. */
export function claveDictamen(o: Pick<ObservacionHistorial, 'id' | 'estado_revision' | 'fecha_revision'>): string | null {
  if (o.estado_revision === 'pendiente_revision' || o.fecha_revision === null) return null;
  return `${o.id}:${o.fecha_revision}`;
}
