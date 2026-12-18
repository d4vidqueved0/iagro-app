/**
 * Polígonos de subparcela (CLAUDE.md §5.7): construcción, validación, área y EWKT.
 * TypeScript puro sobre Turf (offline). Coordenadas en orden GeoJSON [lng, lat], WGS84.
 */
import { area } from '@turf/area';
import { polygon } from '@turf/helpers';
import { kinks } from '@turf/kinks';
import type { Feature, Polygon } from 'geojson';

import type { PosicionGeo } from '@/types/forms';

export const MIN_VERTICES = 3;
export const MAX_VERTICES = 500;
export const MIN_AREA_HA = 0.01;
export const MAX_AREA_HA = 5000;
/** Dos vértices a menos de esta distancia (grados, ~1 cm) se consideran el mismo. */
const EPSILON_GRADOS = 1e-7;

export interface AreaPoligono {
  m2: number;
  ha: number;
}

export type ErrorPoligono =
  | 'pocos_vertices'
  | 'demasiados_vertices'
  | 'fuera_de_rango'
  | 'autointerseccion'
  | 'area_minima'
  | 'area_maxima';

export type ResultadoPoligono =
  | { ok: true; poligono: Feature<Polygon>; area: AreaPoligono }
  | { ok: false; error: ErrorPoligono; mensaje: string };

const MENSAJES: Record<ErrorPoligono, string> = {
  pocos_vertices: `Marca al menos ${MIN_VERTICES} vértices distintos.`,
  demasiados_vertices: `Máximo ${MAX_VERTICES} vértices por subparcela.`,
  fuera_de_rango: 'Hay coordenadas fuera de rango.',
  autointerseccion: 'Los bordes se cruzan entre sí: reordena o corrige los vértices.',
  area_minima: `La superficie mínima es ${MIN_AREA_HA} ha.`,
  area_maxima: `La superficie máxima es ${MAX_AREA_HA.toLocaleString('es-CL')} ha.`,
};

function mismo(a: PosicionGeo, b: PosicionGeo): boolean {
  return Math.abs(a[0] - b[0]) < EPSILON_GRADOS && Math.abs(a[1] - b[1]) < EPSILON_GRADOS;
}

/** Quita duplicados consecutivos y el cierre explícito (último = primero), si lo hay. */
export function normalizarVertices(vertices: readonly PosicionGeo[]): PosicionGeo[] {
  const limpios: PosicionGeo[] = [];
  for (const v of vertices) {
    const ultimo = limpios[limpios.length - 1];
    if (ultimo === undefined || !mismo(ultimo, v)) limpios.push(v);
  }
  const primero = limpios[0];
  const ultimo = limpios[limpios.length - 1];
  if (limpios.length > 1 && primero !== undefined && ultimo !== undefined && mismo(primero, ultimo)) {
    limpios.pop();
  }
  return limpios;
}

/** Anillo cerrado (el primer vértice se repite al final), como exige GeoJSON. */
export function cerrarAnillo(vertices: readonly PosicionGeo[]): number[][] {
  const anillo = vertices.map(([lng, lat]) => [lng, lat]);
  const primero = anillo[0];
  if (primero !== undefined) anillo.push([...primero]);
  return anillo;
}

export function aFeature(vertices: readonly PosicionGeo[]): Feature<Polygon> {
  return polygon([cerrarAnillo(vertices)]);
}

export function calcularArea(poligono: Feature<Polygon> | Polygon): AreaPoligono {
  const m2 = area(poligono);
  return { m2: Math.round(m2 * 100) / 100, ha: Math.round((m2 / 10_000) * 10_000) / 10_000 };
}

function enRango([lng, lat]: PosicionGeo): boolean {
  return Number.isFinite(lng) && Number.isFinite(lat) && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
}

/**
 * Valida y construye el polígono: ≥ 3 vértices distintos, ≤ 500, coordenadas en rango,
 * sin autointersecciones (@turf/kinks) y área entre MIN_AREA_HA y MAX_AREA_HA.
 */
export function validarPoligono(entrada: readonly PosicionGeo[]): ResultadoPoligono {
  const fallo = (error: ErrorPoligono): ResultadoPoligono => ({ ok: false, error, mensaje: MENSAJES[error] });
  const vertices = normalizarVertices(entrada);
  if (vertices.length < MIN_VERTICES) return fallo('pocos_vertices');
  if (vertices.length > MAX_VERTICES) return fallo('demasiados_vertices');
  if (!vertices.every(enRango)) return fallo('fuera_de_rango');

  const poligono = aFeature(vertices);
  if (kinks(poligono).features.length > 0) return fallo('autointerseccion');

  const superficie = calcularArea(poligono);
  if (superficie.ha < MIN_AREA_HA) return fallo('area_minima');
  if (superficie.ha > MAX_AREA_HA) return fallo('area_maxima');
  return { ok: true, poligono, area: superficie };
}

/** Polígono → EWKT para PostGIS. Orden (longitud latitud), anillo cerrado. */
export function poligonoAEwkt(geometria: Polygon): string {
  const anillos = geometria.coordinates.map(
    (anillo) => `(${anillo.map((p) => `${String(p[0])} ${String(p[1])}`).join(',')})`,
  );
  return `SRID=4326;POLYGON(${anillos.join(',')})`;
}

/** Lee y verifica un GeoJSON `Polygon` serializado (columna local `geometria_geojson`). */
export function parsearGeometria(raw: string): Polygon {
  const g: unknown = JSON.parse(raw);
  if (
    typeof g !== 'object' ||
    g === null ||
    (g as { type?: unknown }).type !== 'Polygon' ||
    !Array.isArray((g as { coordinates?: unknown }).coordinates)
  ) {
    throw new Error('geometria_geojson no es un Polygon GeoJSON');
  }
  return g as Polygon;
}

/** Vértices editables (sin el cierre) a partir de la geometría guardada. */
export function verticesDe(geometria: Polygon): PosicionGeo[] {
  const anillo = geometria.coordinates[0] ?? [];
  return normalizarVertices(anillo.map((p) => [p[0] ?? 0, p[1] ?? 0] as const));
}

export function formatearHectareas(ha: number): string {
  return `${ha.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ha`;
}
