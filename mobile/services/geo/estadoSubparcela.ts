/**
 * Estado fitosanitario ORIENTATIVO de una subparcela (CLAUDE.md §1): deriva de las
 * predicciones de IA de la última observación vinculada. No es diagnóstico; la leyenda del
 * mapa muestra siempre el aviso orientativo.
 *
 * Reglas (umbral = UMBRAL_CONFIANZA_BAJA):
 * - sin observaciones                             → sin_datos
 * - alguna clase ≠ sano con confianza ≥ umbral    → con_signos (la de mayor confianza)
 * - alguna "sano" con confianza ≥ umbral          → sin_signos
 * - sin predicciones o solo poco concluyentes     → sin_clasificar
 */
import { grupoDeClase } from '@/services/resumenPrediccion';
import { ETIQUETAS_GRUPO, UMBRAL_CONFIANZA_BAJA } from '@/types/inferencia';

export type EstadoSubparcela =
  | { tipo: 'sin_datos' }
  | { tipo: 'sin_clasificar'; fechaObservacion: string }
  | { tipo: 'sin_signos'; fechaObservacion: string }
  | { tipo: 'con_signos'; fechaObservacion: string; clase: string; confianza: number };

export type TipoEstado = EstadoSubparcela['tipo'];

export interface PrediccionResumen {
  clase_predicha: string;
  confianza: number;
}

export function estadoSubparcela(
  ultimaObservacion: { fecha_observacion: string } | null,
  /** Última predicción de cada foto de esa observación. */
  predicciones: readonly PrediccionResumen[],
): EstadoSubparcela {
  if (ultimaObservacion === null) return { tipo: 'sin_datos' };
  const fechaObservacion = ultimaObservacion.fecha_observacion;
  const concluyentes = predicciones.filter((p) => p.confianza >= UMBRAL_CONFIANZA_BAJA);

  const conSignos = concluyentes
    .filter((p) => p.clase_predicha !== 'sano')
    .sort((a, b) => b.confianza - a.confianza)[0];
  if (conSignos !== undefined) {
    return {
      tipo: 'con_signos',
      fechaObservacion,
      clase: conSignos.clase_predicha,
      confianza: conSignos.confianza,
    };
  }
  if (concluyentes.some((p) => p.clase_predicha === 'sano')) return { tipo: 'sin_signos', fechaObservacion };
  return { tipo: 'sin_clasificar', fechaObservacion };
}

/** Codificación visual: altura de extrusión (m) y color por estado (leyenda en LeyendaEstado). */
export const VISUAL_ESTADO: Readonly<Record<TipoEstado, { altura: number; color: string; etiqueta: string }>> = {
  sin_datos: { altura: 3, color: '#9AA39E', etiqueta: 'Sin observaciones' },
  sin_clasificar: { altura: 8, color: '#4A7FB5', etiqueta: 'Observada, sin clasificación concluyente' },
  sin_signos: { altura: 14, color: '#3E8E4A', etiqueta: 'Sin signos visibles (orientativo)' },
  con_signos: { altura: 30, color: '#D98E04', etiqueta: 'Con signos compatibles (orientativo)' },
};

export const ORDEN_ESTADOS: readonly TipoEstado[] = ['sin_datos', 'sin_clasificar', 'sin_signos', 'con_signos'];

/**
 * Texto corto para la etiqueta del mapa. Centrado en la roya amarilla: cualquier otra clase con
 * signos se rotula «Otra afección foliar» (el detalle de la observación muestra el resto).
 */
export function textoEstado(estado: EstadoSubparcela): string {
  switch (estado.tipo) {
    case 'sin_datos':
      return 'Sin observaciones';
    case 'sin_clasificar':
      return 'Sin clasificar';
    case 'sin_signos':
      return 'Sin signos visibles';
    case 'con_signos':
      return ETIQUETAS_GRUPO[grupoDeClase(estado.clase)];
  }
}
