/**
 * Límite del predio: un polígono neutro (sin estado del cultivo) que delimita el campo. Es
 * obligatorio y se edita como las subparcelas (rectángulo en metros). Las subparcelas, que son la
 * unidad de cultivo, deben quedar dentro (CLAUDE.md §5.7). TypeScript puro y offline.
 *
 * Supabase valida lo mismo con `ST_CoveredBy` y 1 m de margen (migración
 * `20261212000002_limite_predio.sql`); la app es más estricta (1 m² fuera como máximo).
 */
import { area } from '@turf/area';
import { feature, featureCollection } from '@turf/helpers';
import { intersect } from '@turf/intersect';
import type { Polygon } from 'geojson';

import { MAX_AREA_HA, MIN_AREA_HA, parsearGeometria } from '@/services/geo/poligono';
import { acotarLado, type Rectangulo } from '@/services/geo/rectangulo';
import type { SubparcelaGeo } from '@/services/geo/solape';
import type { PosicionGeo } from '@/types/forms';

/** Forma predeterminada si no se indican hectáreas: 1 ha (100 m × 100 m). */
export const LIMITE_PREDETERMINADO_HA = 1;
/** Superficie máxima fuera del límite que se atribuye a redondeo o a un borde compartido. */
export const TOLERANCIA_LIMITE_M2 = 1;

/** Cuadrado inicial del límite: de la superficie indicada o, sin ella, de 1 ha. */
export function rectanguloLimiteInicial(centro: PosicionGeo, superficieHa: number | null): Rectangulo {
  const ha =
    superficieHa !== null && Number.isFinite(superficieHa) && superficieHa >= MIN_AREA_HA && superficieHa <= MAX_AREA_HA
      ? superficieHa
      : LIMITE_PREDETERMINADO_HA;
  const lado = acotarLado(Math.sqrt(ha * 10_000));
  return { centro, largo: lado, ancho: lado, giro: 0 };
}

/** Límite guardado (GeoJSON) → `Polygon`, o null si no hay o no se puede leer. */
export function limiteDePredio(limiteGeojson: string | null): Polygon | null {
  if (limiteGeojson === null) return null;
  try {
    return parsearGeometria(limiteGeojson);
  } catch {
    return null;
  }
}

/** m² de `sub` que quedan fuera de `limite`. */
export function m2FueraDelLimite(sub: Polygon, limite: Polygon): number {
  const total = area(sub);
  let dentro = 0;
  try {
    const cruce = intersect(featureCollection([feature(sub), feature(limite)]));
    dentro = cruce === null ? 0 : area(cruce);
  } catch {
    // Geometría degenerada: no bloquea en la app; Supabase valida igual.
    return 0;
  }
  return Math.max(0, total - dentro);
}

export function subparcelaDentroDelLimite(sub: Polygon, limite: Polygon): boolean {
  return m2FueraDelLimite(sub, limite) <= TOLERANCIA_LIMITE_M2;
}

/** Primera subparcela que quedaría fuera del límite, o null si todas caben. */
export function subparcelaFueraDelLimite(
  limite: Polygon,
  subparcelas: readonly SubparcelaGeo[],
): { id: string; nombre: string; m2: number } | null {
  for (const s of subparcelas) {
    const m2 = m2FueraDelLimite(s.geometria, limite);
    if (m2 > TOLERANCIA_LIMITE_M2) return { id: s.id, nombre: s.nombre, m2: Math.round(m2) };
  }
  return null;
}
