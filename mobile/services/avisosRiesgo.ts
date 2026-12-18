/**
 * Planificación pura de las notificaciones locales de riesgo alto (Bloque 4, CLAUDE.md §5.12).
 *
 * Tras cada evaluación se cancelan los avisos programados del predio y se vuelven a programar:
 * uno por ventana alta, 2 h antes de su inicio. Si esa hora ya pasó pero la ventana sigue
 * vigente, se avisa al instante una sola vez. `avisadas` recuerda las ventanas (por su inicio)
 * ya programadas o avisadas, para no repetir el aviso inmediato en la siguiente evaluación.
 */
import type { VentanaRiesgo } from '@/types/riesgo';

export const ANTICIPACION_AVISO_MS = 2 * 3600_000;

export interface AvisoPlanificado {
  ventana: VentanaRiesgo;
  /** Fecha de entrega; `null` = al instante. */
  fecha: Date | null;
}

export interface PlanAvisos {
  avisos: AvisoPlanificado[];
  /** Inicios de ventanas altas ya cubiertas, para guardar con la evaluación. */
  avisadas: string[];
}

export function planificarAvisos(
  ventanas: readonly VentanaRiesgo[],
  now: Date,
  avisadasPrevias: readonly string[],
): PlanAvisos {
  const previas = new Set(avisadasPrevias);
  const avisos: AvisoPlanificado[] = [];
  const avisadas: string[] = [];

  for (const v of ventanas) {
    if (!v.alta) continue;
    const fin = new Date(v.fin).getTime();
    if (Number.isNaN(fin) || fin <= now.getTime()) continue;
    const entrega = new Date(new Date(v.inicio).getTime() - ANTICIPACION_AVISO_MS);
    if (entrega.getTime() > now.getTime()) {
      avisos.push({ ventana: v, fecha: entrega });
      avisadas.push(v.inicio);
    } else if (!previas.has(v.inicio)) {
      avisos.push({ ventana: v, fecha: null });
      avisadas.push(v.inicio);
    } else {
      avisadas.push(v.inicio);
    }
  }
  return { avisos, avisadas };
}
