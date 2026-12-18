/**
 * Solapes entre subparcelas del mismo predio (CLAUDE.md §5.7). Se bloquean en la app y en
 * Supabase (trigger con ST_Relate '2********'). Compartir un borde está permitido: una
 * intersección menor a TOLERANCIA_M2 se atribuye a ruido del GPS o a un borde común.
 */
import { area } from '@turf/area';
import { feature, featureCollection } from '@turf/helpers';
import { intersect } from '@turf/intersect';
import type { Feature, MultiPolygon, Polygon } from 'geojson';

export const TOLERANCIA_SOLAPE_M2 = 1;

export interface SubparcelaGeo {
  id: string;
  nombre: string;
  geometria: Polygon;
}

export interface Solape {
  id: string;
  nombre: string;
  m2: number;
}

/** Primera subparcela (distinta de `excluirId`) cuyo interior se cruza con `nuevo`. */
export function buscarSolape(
  nuevo: Polygon,
  existentes: readonly SubparcelaGeo[],
  excluirId: string | null = null,
): Solape | null {
  const a = feature(nuevo);
  for (const s of existentes) {
    if (s.id === excluirId) continue;
    let cruce: Feature<Polygon | MultiPolygon> | null;
    try {
      cruce = intersect(featureCollection([a, feature(s.geometria)]));
    } catch {
      // Geometría degenerada guardada (no debería ocurrir): no bloquea, Supabase valida.
      continue;
    }
    if (cruce === null) continue;
    const m2 = area(cruce);
    if (m2 > TOLERANCIA_SOLAPE_M2) return { id: s.id, nombre: s.nombre, m2: Math.round(m2) };
  }
  return null;
}
