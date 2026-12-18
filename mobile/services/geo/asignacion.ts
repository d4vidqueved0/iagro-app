/** Sugerencia de subparcela para una observación por punto-en-polígono (offline). */
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';

import type { SubparcelaGeo } from './solape';

export function subparcelaQueContiene(
  coords: { lat: number; lng: number },
  subparcelas: readonly SubparcelaGeo[],
): string | null {
  const p = point([coords.lng, coords.lat]);
  return subparcelas.find((s) => booleanPointInPolygon(p, s.geometria))?.id ?? null;
}
