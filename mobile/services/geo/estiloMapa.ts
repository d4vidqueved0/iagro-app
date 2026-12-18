/**
 * Datos GeoJSON de las capas propias del mapa (CLAUDE.md §5.7). El estilo base (cartografía
 * OpenFreeMap embebida) está en `estiloBase.ts`. Las capas propias funcionan sin red y sus
 * etiquetas se dibujan con `Marker` (vistas RN), no con capas `symbol`.
 */
import { bbox } from '@turf/bbox';
import { centroid } from '@turf/centroid';
import { featureCollection, feature, point } from '@turf/helpers';
import type { FeatureCollection, Point, Polygon } from 'geojson';

import type { PosicionGeo } from '@/types/forms';

import { VISUAL_ESTADO, type EstadoSubparcela } from './estadoSubparcela';
import { cerrarAnillo } from './poligono';

/** Zona triguera del sur de Chile: centro si el predio no tiene datos geográficos. */
export const CENTRO_POR_DEFECTO: PosicionGeo = [-72.6, -38.7];

export const COLOR_SELECCION = '#1F2421';
export const COLOR_REFERENCIA = '#7B8580';
export const COLOR_EDICION = '#B3261E';
/** Límite del predio: neutro, sin estado del cultivo (borde punteado y relleno muy tenue). */
export const COLOR_LIMITE = '#334155';

export interface SubparcelaMapa {
  id: string;
  nombre: string;
  area_hectareas: number;
  geometria: Polygon;
  estado: EstadoSubparcela;
}

export interface PropiedadesSubparcela {
  id: string;
  altura: number;
  color: string;
  seleccionada: boolean;
}

export function coleccionSubparcelas(
  subparcelas: readonly SubparcelaMapa[],
  seleccionadaId: string | null,
): FeatureCollection<Polygon, PropiedadesSubparcela> {
  return featureCollection(
    subparcelas.map((s) => {
      const visual = VISUAL_ESTADO[s.estado.tipo];
      return feature<Polygon, PropiedadesSubparcela>(
        s.geometria,
        { id: s.id, altura: visual.altura, color: visual.color, seleccionada: s.id === seleccionadaId },
        { id: s.id },
      );
    }),
  );
}

/** Polígono en edición (contorno abierto si aún no hay 3 vértices) y sus vértices. */
export function coleccionEdicion(vertices: readonly PosicionGeo[]): {
  contorno: FeatureCollection;
  vertices: FeatureCollection<Point>;
} {
  const puntos = featureCollection(vertices.map(([lng, lat]) => point([lng, lat])));
  if (vertices.length < 2) return { contorno: featureCollection([]), vertices: puntos };
  const coords = vertices.length >= 3 ? cerrarAnillo(vertices) : vertices.map(([lng, lat]) => [lng, lat]);
  const contorno = featureCollection([
    feature({ type: 'LineString', coordinates: coords } as const, {}),
  ]);
  return { contorno, vertices: puntos };
}

/** Centro para la etiqueta de cada subparcela. */
export function centroDe(geometria: Polygon): PosicionGeo {
  const [lng, lat] = centroid(geometria).geometry.coordinates;
  return [lng ?? 0, lat ?? 0];
}

export type Limites = [oeste: number, sur: number, este: number, norte: number];

/** Límites [oeste, sur, este, norte] (formato `LngLatBounds` de MapLibre), o null sin datos. */
export function limites(geometrias: readonly Polygon[]): Limites | null {
  if (geometrias.length === 0) return null;
  const [oeste, sur, este, norte] = bbox(featureCollection(geometrias.map((g) => feature(g))));
  return [oeste, sur, este, norte];
}
