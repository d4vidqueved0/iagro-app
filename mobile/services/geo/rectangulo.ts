/**
 * Subparcelas rectangulares: una forma predefinida que se ubica, dimensiona y gira en metros,
 * en vez de marcar vértices a mano (QA fase 5, hallazgo 2). TypeScript puro y offline.
 *
 * Proyección local equirectangular alrededor de un origen: a la escala de un predio (pocos km)
 * el error es despreciable y, al ser afín en grados, una recta en metros es recta en grados.
 * Eso permite pegar un rectángulo a un lado vecino sin solapes también para PostGIS.
 */
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';
import type { Polygon } from 'geojson';

import type { PosicionGeo } from '@/types/forms';

/** Radio medio terrestre (m), el mismo que usa Turf. */
const RADIO_M = 6_371_008.8;
const RAD = Math.PI / 180;

export const MIN_LADO_M = 5;
/** 7.000 m × 7.000 m = 4.900 ha, bajo el máximo de 5.000 ha por subparcela. */
export const MAX_LADO_M = 7_000;
/** Holgura al pegar: evita que el redondeo genere un solape que Supabase rechazaría. */
export const SEPARACION_PEGADO_M = 0.01;
/** Lados más cortos que esto no se ofrecen para pegar. */
const LADO_MINIMO_PEGAR_M = MIN_LADO_M;
const MAX_LADOS_OFRECIDOS = 8;

export interface Rectangulo {
  centro: PosicionGeo;
  /** Metros a lo largo del eje principal. */
  largo: number;
  /** Metros perpendiculares al eje principal. */
  ancho: number;
  /** Rumbo del eje principal en grados, horario desde el norte. */
  giro: number;
}

type Vec = readonly [x: number, y: number];

function aLocal(origen: PosicionGeo, p: PosicionGeo): Vec {
  return [
    (p[0] - origen[0]) * RAD * RADIO_M * Math.cos(origen[1] * RAD),
    (p[1] - origen[1]) * RAD * RADIO_M,
  ];
}

function aGeo(origen: PosicionGeo, [x, y]: Vec): PosicionGeo {
  return [
    origen[0] + x / (RAD * RADIO_M * Math.cos(origen[1] * RAD)),
    origen[1] + y / (RAD * RADIO_M),
  ];
}

/** Eje principal `u` (rumbo `giro`) y eje perpendicular `v` (rumbo `giro + 90°`), en (este, norte). */
function ejes(giro: number): { u: Vec; v: Vec } {
  const g = giro * RAD;
  return { u: [Math.sin(g), Math.cos(g)], v: [Math.cos(g), -Math.sin(g)] };
}

export function acotarLado(m: number): number {
  if (!Number.isFinite(m)) return MIN_LADO_M;
  return Math.min(MAX_LADO_M, Math.max(MIN_LADO_M, Math.round(m * 10) / 10));
}

/** Giro equivalente en [0, 180): un rectángulo girado 180° es el mismo. */
export function giroVisible(giro: number): number {
  return Math.round((((giro % 180) + 180) % 180) * 10) / 10;
}

/** Las cuatro esquinas, sin repetir la primera. */
export function verticesRectangulo(r: Rectangulo): PosicionGeo[] {
  const { u, v } = ejes(r.giro);
  const l = r.largo / 2;
  const a = r.ancho / 2;
  const esquinas: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  return esquinas.map(([su, sv]) => aGeo(r.centro, [su * l * u[0] + sv * a * v[0], su * l * u[1] + sv * a * v[1]]));
}

/** Desplaza el centro `adelante` metros por el eje principal y `derecha` por el perpendicular. */
export function moverRectangulo(r: Rectangulo, adelante: number, derecha: number): Rectangulo {
  const { u, v } = ejes(r.giro);
  return { ...r, centro: aGeo(r.centro, [adelante * u[0] + derecha * v[0], adelante * u[1] + derecha * v[1]]) };
}

/** Lado del rectángulo: `adelante`/`atras` cierran el largo (eje `u`); `derecha`/`izquierda`, el ancho (eje `v`). */
export type LadoRectangulo = 'adelante' | 'atras' | 'derecha' | 'izquierda';

/**
 * Estira (o encoge, con `metros` negativo) un lado hacia afuera dejando fijo el opuesto: el centro
 * se corre la mitad de lo que cambia la medida. La medida se acota a [MIN_LADO_M, MAX_LADO_M].
 */
export function estirarRectangulo(r: Rectangulo, lado: LadoRectangulo, metros: number): Rectangulo {
  const enLargo = lado === 'adelante' || lado === 'atras';
  const antes = enLargo ? r.largo : r.ancho;
  const despues = acotarLado(antes + metros);
  const signo = lado === 'adelante' || lado === 'derecha' ? 1 : -1;
  const corrido = (signo * (despues - antes)) / 2;
  const movido = enLargo ? moverRectangulo(r, corrido, 0) : moverRectangulo(r, 0, corrido);
  return enLargo ? { ...movido, largo: despues } : { ...movido, ancho: despues };
}

/** Punto medio de un lado (para dibujar su tirador). */
export function puntoMedioLado(r: Rectangulo, lado: LadoRectangulo): PosicionGeo {
  const mitad = (lado === 'adelante' || lado === 'atras' ? r.largo : r.ancho) / 2;
  if (lado === 'adelante') return moverRectangulo(r, mitad, 0).centro;
  if (lado === 'atras') return moverRectangulo(r, -mitad, 0).centro;
  return moverRectangulo(r, 0, lado === 'derecha' ? mitad : -mitad).centro;
}

/** Ejes del rectángulo en (este, norte), unitarios: `u` a lo largo, `v` a lo ancho. */
export function ejesRectangulo(giro: number): { u: readonly [number, number]; v: readonly [number, number] } {
  return ejes(giro);
}

function rumbo([x, y]: Vec): number {
  return ((Math.atan2(x, y) / RAD) % 360 + 360) % 360;
}

function largoVec([x, y]: Vec): number {
  return Math.hypot(x, y);
}

function lado(geometria: Polygon, indice: number): [PosicionGeo, PosicionGeo] | null {
  const anillo = geometria.coordinates[0] ?? [];
  const a = anillo[indice];
  const b = anillo[indice + 1];
  if (a === undefined || b === undefined) return null;
  return [
    [a[0] ?? 0, a[1] ?? 0],
    [b[0] ?? 0, b[1] ?? 0],
  ];
}

const PUNTOS_CARDINALES = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'] as const;
export type PuntoCardinal = (typeof PUNTOS_CARDINALES)[number];

export interface LadoPegable {
  indice: number;
  largoM: number;
  /** Hacia dónde mira el lado desde la subparcela vecina (dónde quedará el rectángulo). */
  orientacion: PuntoCardinal;
}

/** Normal exterior del lado `indice` (unitaria, en metros locales con origen en su punto medio). */
function normalExterior(geometria: Polygon, p1: PosicionGeo, p2: PosicionGeo): { medio: PosicionGeo; u: Vec; fuera: Vec; largo: number } | null {
  const medio: PosicionGeo = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
  const a = aLocal(medio, p1);
  const b = aLocal(medio, p2);
  const d: Vec = [b[0] - a[0], b[1] - a[1]];
  const largo = largoVec(d);
  if (largo < 1e-6) return null;
  const u: Vec = [d[0] / largo, d[1] / largo];
  const v: Vec = [u[1], -u[0]];
  const prueba = aGeo(medio, [v[0] * 0.5, v[1] * 0.5]);
  const adentro = booleanPointInPolygon(point([prueba[0], prueba[1]]), geometria);
  return { medio, u, fuera: adentro ? [-v[0], -v[1]] : v, largo };
}

/** Lados de una subparcela vecina a los que se puede pegar un rectángulo (los más largos). */
export function ladosPegables(geometria: Polygon): LadoPegable[] {
  const anillo = geometria.coordinates[0] ?? [];
  const lados: LadoPegable[] = [];
  for (let i = 0; i < anillo.length - 1; i += 1) {
    const extremos = lado(geometria, i);
    if (extremos === null) continue;
    const n = normalExterior(geometria, extremos[0], extremos[1]);
    if (n === null || n.largo < LADO_MINIMO_PEGAR_M) continue;
    const sector = Math.round(rumbo(n.fuera) / 45) % 8;
    lados.push({ indice: i, largoM: Math.round(n.largo), orientacion: PUNTOS_CARDINALES[sector] ?? 'norte' });
  }
  return lados.sort((x, y) => y.largoM - x.largoM).slice(0, MAX_LADOS_OFRECIDOS);
}

/**
 * Pega el rectángulo por fuera del lado `indice` de `vecina`: su eje principal queda paralelo
 * al lado y su borde a SEPARACION_PEGADO_M. `desplazamiento` (m) lo corre a lo largo del lado
 * desde su punto medio. Conserva largo y ancho. Devuelve null si el lado no existe.
 */
export function pegarRectangulo(
  r: Rectangulo,
  vecina: Polygon,
  indice: number,
  desplazamiento: number,
): Rectangulo | null {
  const extremos = lado(vecina, indice);
  if (extremos === null) return null;
  const n = normalExterior(vecina, extremos[0], extremos[1]);
  if (n === null) return null;
  const s = r.ancho / 2 + SEPARACION_PEGADO_M;
  const centro = aGeo(n.medio, [n.u[0] * desplazamiento + n.fuera[0] * s, n.u[1] * desplazamiento + n.fuera[1] * s]);
  return { ...r, centro, giro: rumbo(n.u) };
}

/** Rectángulo exacto si el polígono lo es (4 esquinas en ángulo recto); si no, null. */
export function rectanguloExacto(geometria: Polygon): Rectangulo | null {
  const anillo = geometria.coordinates[0] ?? [];
  if (anillo.length !== 5) return null;
  const p = anillo.slice(0, 4).map((c): PosicionGeo => [c[0] ?? 0, c[1] ?? 0]);
  const [p0, p1, p2, p3] = p as [PosicionGeo, PosicionGeo, PosicionGeo, PosicionGeo];
  const centro: PosicionGeo = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
  const l = [p0, p1, p2, p3].map((x) => aLocal(centro, x));
  const lados: Vec[] = l.map((x, i) => {
    const y = l[(i + 1) % 4] as Vec;
    return [y[0] - x[0], y[1] - x[1]];
  });
  const [a, b, c, d] = lados as [Vec, Vec, Vec, Vec];
  const largoA = largoVec(a);
  const largoB = largoVec(b);
  if (largoA < 1e-3 || largoB < 1e-3) return null;
  const tol = 0.005; // ~0,3° y 0,5 % de diferencia entre lados opuestos.
  const recto = Math.abs((a[0] * b[0] + a[1] * b[1]) / (largoA * largoB)) < tol;
  const paralelos =
    Math.abs(largoVec(c) - largoA) / largoA < tol && Math.abs(largoVec(d) - largoB) / largoB < tol;
  if (!recto || !paralelos) return null;
  return { centro, largo: Math.round(largoA * 10) / 10, ancho: Math.round(largoB * 10) / 10, giro: rumbo(a) };
}

/**
 * Rectángulo que envuelve un polígono irregular, alineado con su lado más largo. Sirve de
 * punto de partida al editar una subparcela que se dibujó con vértices.
 */
export function rectanguloEnvolvente(geometria: Polygon): Rectangulo {
  const anillo = (geometria.coordinates[0] ?? []).map((c): PosicionGeo => [c[0] ?? 0, c[1] ?? 0]);
  const origen = anillo[0] ?? [0, 0];
  const locales = anillo.map((p) => aLocal(origen, p));
  let mejor: Vec = [0, 1];
  let mejorLargo = 0;
  for (let i = 0; i < locales.length - 1; i += 1) {
    const a = locales[i] as Vec;
    const b = locales[i + 1] as Vec;
    const d: Vec = [b[0] - a[0], b[1] - a[1]];
    if (largoVec(d) > mejorLargo) {
      mejorLargo = largoVec(d);
      mejor = d;
    }
  }
  const giro = rumbo(mejor);
  const { u, v } = ejes(giro);
  const pu = locales.map(([x, y]) => x * u[0] + y * u[1]);
  const pv = locales.map(([x, y]) => x * v[0] + y * v[1]);
  const [minU, maxU, minV, maxV] = [Math.min(...pu), Math.max(...pu), Math.min(...pv), Math.max(...pv)];
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  return {
    centro: aGeo(origen, [cu * u[0] + cv * v[0], cu * u[1] + cv * v[1]]),
    largo: acotarLado(maxU - minU),
    ancho: acotarLado(maxV - minV),
    giro,
  };
}
