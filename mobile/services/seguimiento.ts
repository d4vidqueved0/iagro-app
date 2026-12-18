/**
 * Lógica pura de la línea de tiempo del seguimiento (Bloque 3): hitos en orden cronológico y
 * el par de fotos «antes vs. después». Sin acceso a datos: se prueba sin SQLite.
 */
import type { LineaDeTiempo } from '@/db/repositories/seguimiento';
import type { FotografiaLocal, ObservacionLocal } from '@/types/local';

export type Hito =
  | { tipo: 'deteccion'; fecha: string; observacion: ObservacionLocal }
  | { tipo: 'prescripcion'; fecha: string }
  | { tipo: 'aplicacion'; fecha: string }
  | { tipo: 'control'; fecha: string; observacion: ObservacionLocal; numero: number };

/** Hitos del tratamiento, del más antiguo al más reciente. */
export function hitosLineaDeTiempo(linea: Pick<LineaDeTiempo, 'tratamiento' | 'origen' | 'controles'>): Hito[] {
  const { tratamiento: t, origen, controles } = linea;
  const hitos: Hito[] = [];
  if (origen !== null) hitos.push({ tipo: 'deteccion', fecha: origen.fecha_observacion, observacion: origen });
  if (t.fecha_prescripcion !== null) hitos.push({ tipo: 'prescripcion', fecha: t.fecha_prescripcion });
  if (t.fecha_aplicacion !== null) hitos.push({ tipo: 'aplicacion', fecha: t.fecha_aplicacion });
  controles.forEach((c, i) => hitos.push({ tipo: 'control', fecha: c.fecha_observacion, observacion: c, numero: i + 1 }));
  // Orden estable: a igual instante se respeta el orden lógico (detección, prescripción, …).
  // `fecha_aplicacion` es solo una fecha (`YYYY-MM-DD`): frente a ella se compara por día local, y
  // en el mismo día manda el orden lógico (no puede quedar antes de la prescripción de ese día).
  return hitos
    .map((h, i) => ({ h, i, t: Date.parse(h.fecha), dia: diaLocal(h.fecha), soloFecha: SOLO_FECHA.test(h.fecha) }))
    .sort((a, b) => {
      if (Number.isNaN(a.t) || Number.isNaN(b.t)) return a.i - b.i;
      if (a.soloFecha || b.soloFecha) return a.dia === b.dia ? a.i - b.i : a.dia < b.dia ? -1 : 1;
      return a.t === b.t ? a.i - b.i : a.t - b.t;
    })
    .map(({ h }) => h);
}

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Día calendario local (`YYYY-MM-DD`) de una fecha ISO; una fecha sola se toma tal cual. */
function diaLocal(fecha: string): string {
  if (SOLO_FECHA.test(fecha)) return fecha;
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return fecha;
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export interface AntesDespues {
  antes: FotografiaLocal;
  despues: FotografiaLocal;
  /** Control al que corresponde la foto «después» (el más reciente con foto). */
  control: ObservacionLocal;
}

/** Primera foto del diagnóstico inicial frente a la del control más reciente con foto. */
export function antesDespues(linea: LineaDeTiempo): AntesDespues | null {
  const antes = linea.origen !== null ? linea.fotos[linea.origen.id]?.[0] : undefined;
  if (antes === undefined) return null;
  for (let i = linea.controles.length - 1; i >= 0; i -= 1) {
    const control = linea.controles[i];
    const despues = control !== undefined ? linea.fotos[control.id]?.[0] : undefined;
    if (control !== undefined && despues !== undefined) return { antes, despues, control };
  }
  return null;
}
