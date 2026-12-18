/**
 * Resumen de una predicción para la vista del agricultor (centrada en la roya amarilla).
 * Agrupa las 5 clases del modelo en 3 grupos que siempre suman lo mismo que la distribución
 * original: roya amarilla, sano y otra afección (roya parda, septoria y carbón volador).
 * Es solo presentación: `predicciones_ia` conserva las 5 probabilidades.
 */
import { distribucionOrdenada } from '@/db/repositories/predicciones';
import { CLASES_MODELO, GRUPOS_VISTA, type GrupoVista } from '@/types/inferencia';

export interface ProbabilidadGrupo {
  grupo: GrupoVista;
  probabilidad: number;
}

/** Grupo de una clase del modelo; cualquier otra clase (o una desconocida) es «otra afección». */
export function grupoDeClase(clase: string): GrupoVista {
  if (clase === 'roya_amarilla') return 'roya_amarilla';
  if (clase === 'sano') return 'sano';
  return 'otra_afeccion';
}

/** Distribución JSON guardada → los 3 grupos en orden fijo (un JSON inválido da ceros). */
export function agruparDistribucion(raw: string): ProbabilidadGrupo[] {
  const suma: Record<GrupoVista, number> = { roya_amarilla: 0, sano: 0, otra_afeccion: 0 };
  for (const { clase, probabilidad } of distribucionOrdenada(raw, CLASES_MODELO)) {
    suma[grupoDeClase(clase)] += probabilidad;
  }
  return GRUPOS_VISTA.map((grupo) => ({ grupo, probabilidad: suma[grupo] }));
}
