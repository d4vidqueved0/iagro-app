/**
 * Bandeja del agrónomo como COLA DE TRABAJO (Mejoras V3): lógica pura, probada aparte.
 *
 * - Dos grupos: «Por revisar» (`pendiente_revision`) y «Esperando antecedentes»
 *   (`requiere_antecedentes`, la pelota está en el agricultor).
 * - En «Por revisar», primero la clase IA preliminar más relevante para la roya y, a igual
 *   clase, la que lleva más días esperando. La IA solo ordena: no reemplaza revisar las fotos.
 * - Días de espera: desde la última actualización del agricultor (o la captura) si está por
 *   revisar; desde el dictamen si espera antecedentes.
 */
import type { ObservacionEnRevision } from '@/db/repositories/bandeja';
import type { ClaseModelo } from '@/types/inferencia';

/** Menor = antes en la cola. Sin predicción, al final de las que la tienen. */
const PRIORIDAD_CLASE: Record<ClaseModelo, number> = {
  roya_amarilla: 0,
  roya_parda: 1,
  septoria: 2,
  carbon_volador: 3,
  sano: 4,
};
const SIN_CLASE = 5;

/** Desde este número de días la espera se marca en ámbar. */
export const DIAS_ESPERA_ALERTA = 3;

const DIA_MS = 86_400_000;

export type FilaCola =
  | { tipo: 'grupo'; id: string; titulo: string; cantidad: number }
  | { tipo: 'cola'; id: string; dato: ObservacionEnRevision; dias: number; alertaCercana: boolean };

function prioridad(clase: string | null): number {
  return clase !== null && clase in PRIORIDAD_CLASE ? PRIORIDAD_CLASE[clase as ClaseModelo] : SIN_CLASE;
}

/** Desde cuándo espera la observación (ISO). */
export function esperaDesde(o: ObservacionEnRevision): string {
  if (o.estado_revision === 'requiere_antecedentes') return o.fecha_revision ?? o.updated_at ?? o.fecha_observacion;
  return o.updated_at ?? o.fecha_observacion;
}

/** Días completos de espera (0 si es de hoy o la fecha no es válida). */
export function diasEsperando(o: ObservacionEnRevision, now: Date): number {
  const desde = new Date(esperaDesde(o)).getTime();
  if (Number.isNaN(desde)) return 0;
  return Math.max(0, Math.floor((now.getTime() - desde) / DIA_MS));
}

export function textoEspera(dias: number): string {
  if (dias === 0) return 'Esperando desde hoy';
  return dias === 1 ? 'Esperando hace 1 día' : `Esperando hace ${dias} días`;
}

/** Filas de la cola con encabezados de grupo. `prediosConAlerta`: predios con alerta cercana vigente. */
export function filasCola(
  lista: readonly ObservacionEnRevision[],
  prediosConAlerta: ReadonlySet<string>,
  now: Date,
): FilaCola[] {
  const fila = (o: ObservacionEnRevision): Extract<FilaCola, { tipo: 'cola' }> => ({
    tipo: 'cola',
    id: o.id,
    dato: o,
    dias: diasEsperando(o, now),
    alertaCercana: prediosConAlerta.has(o.predio_id),
  });
  const porRevisar = lista
    .filter((o) => o.estado_revision === 'pendiente_revision')
    .map(fila)
    .sort((a, b) => prioridad(a.dato.clase_ia) - prioridad(b.dato.clase_ia) || b.dias - a.dias);
  const esperando = lista
    .filter((o) => o.estado_revision === 'requiere_antecedentes')
    .map(fila)
    .sort((a, b) => b.dias - a.dias);

  const filas: FilaCola[] = [];
  if (porRevisar.length > 0) {
    filas.push({ tipo: 'grupo', id: 'grupo:por_revisar', titulo: 'Por revisar', cantidad: porRevisar.length }, ...porRevisar);
  }
  if (esperando.length > 0) {
    filas.push(
      { tipo: 'grupo', id: 'grupo:esperando', titulo: 'Esperando antecedentes', cantidad: esperando.length },
      ...esperando,
    );
  }
  return filas;
}

/** Resumen de la cola, p. ej. «3 por revisar · la más antigua hace 4 días». */
export function resumenCola(filas: readonly FilaCola[]): string | null {
  const porRevisar = filas.filter(
    (f): f is Extract<FilaCola, { tipo: 'cola' }> => f.tipo === 'cola' && f.dato.estado_revision === 'pendiente_revision',
  );
  if (porRevisar.length === 0) return null;
  const max = Math.max(...porRevisar.map((f) => f.dias));
  const antigua = max === 0 ? 'todas de hoy' : `la más antigua hace ${max === 1 ? '1 día' : `${max} días`}`;
  return `${porRevisar.length} por revisar · ${antigua}`;
}
