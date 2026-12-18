/**
 * Proyección Web Mercator síncrona entre coordenadas y píxeles de la vista del mapa, para los
 * tiradores que estiran, giran y mueven la forma en edición. TypeScript puro y offline.
 *
 * Solo vale para un mapa sin giro ni inclinación (el editor fija `touchRotate` y `touchPitch` en
 * false): arriba es el norte. MapLibre usa teselas de 512 px, así que el mundo mide
 * `512 · 2^zoom` píxeles. Calcularlo aquí evita las llamadas asíncronas `project`/`unproject`
 * durante un arrastre.
 */
import type { PosicionGeo } from '@/types/forms';

const TESELA_PX = 512;
/** Circunferencia ecuatorial (m) de Web Mercator. */
const CIRCUNFERENCIA_M = 40_075_016.686;
const RAD = Math.PI / 180;

export interface Vista {
  /** Centro de la cámara (lng, lat). */
  centro: PosicionGeo;
  zoom: number;
  /** Tamaño de la vista del mapa en píxeles (unidades de React Native). */
  ancho: number;
  alto: number;
}

export type Punto = readonly [x: number, y: number];

function mundo(zoom: number): number {
  return TESELA_PX * 2 ** zoom;
}

function aMundo([lng, lat]: PosicionGeo, zoom: number): Punto {
  const w = mundo(zoom);
  const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat)) * RAD);
  return [((lng + 180) / 360) * w, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * w];
}

/** Píxel de la vista donde cae una coordenada. */
export function aPantalla(v: Vista, p: PosicionGeo): Punto {
  const [cx, cy] = aMundo(v.centro, v.zoom);
  const [x, y] = aMundo(p, v.zoom);
  return [x - cx + v.ancho / 2, y - cy + v.alto / 2];
}

/** Coordenada bajo un píxel de la vista (inversa de `aPantalla`). */
export function aGeoDesdePantalla(v: Vista, [px, py]: Punto): PosicionGeo {
  const w = mundo(v.zoom);
  const [cx, cy] = aMundo(v.centro, v.zoom);
  const x = px - v.ancho / 2 + cx;
  const y = py - v.alto / 2 + cy;
  const lng = (x / w) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / w))) * 180) / Math.PI;
  return [lng, lat];
}

/** Metros que cubre un píxel a esa latitud y zoom. */
export function metrosPorPixel(lat: number, zoom: number): number {
  return (CIRCUNFERENCIA_M * Math.cos(lat * RAD)) / mundo(zoom);
}

/** Rumbo (grados, horario desde el norte) del vector de pantalla `de → a` (y crece hacia abajo). */
export function rumboPantalla(de: Punto, a: Punto): number {
  const r = Math.atan2(a[0] - de[0], -(a[1] - de[1])) / RAD;
  return ((r % 360) + 360) % 360;
}

/** Ajusta el giro al múltiplo de `paso` más cercano si está a menos de `tolerancia` grados. */
export function imanGiro(grados: number, paso = 15, tolerancia = 3): number {
  const g = ((grados % 360) + 360) % 360;
  const cercano = Math.round(g / paso) * paso;
  return Math.abs(g - cercano) <= tolerancia ? cercano % 360 : Math.round(g * 10) / 10;
}
