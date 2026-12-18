/**
 * Estilo MapLibre EMBEBIDO con cartografía base real (Bloque 2; CLAUDE.md §5.7).
 *
 * - El estilo es un objeto de la app, nunca una URL de estilo remota: sin red el mapa igual
 *   carga, dibuja el fondo y las capas propias (subparcelas, extrusiones, marcadores).
 * - La base es vectorial de **OpenFreeMap** (gratuita, sin clave; esquema OpenMapTiles). Con red
 *   se descargan sus teselas y, solo para los rótulos de la base, sus `glyphs`. Sin red las
 *   teselas fallan en silencio (más lo que MapLibre ya tenga en caché).
 * - Subconjunto liviano de capas (agua, cobertura y uso de suelo, caminos, edificios y nombres
 *   de lugares) para no cargar la RAM de equipos de 4 GB.
 * - Atribución obligatoria visible: `ATRIBUCION_MAPA` (la muestra `MapaSeguro`).
 */
import type { StyleSpecification } from '@maplibre/maplibre-react-native';

export const FUENTE_BASE_URL = 'https://tiles.openfreemap.org/planet';
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const ATRIBUCION_MAPA = '© OpenFreeMap · © OpenMapTiles · Datos © OpenStreetMap';

/** Id de la fuente vectorial de la base; las capas propias usan otras fuentes GeoJSON. */
export const FUENTE_BASE = 'base';
export const COLOR_FONDO = '#E9EDE4';
const FUENTE_TEXTO = ['Noto Sans Regular'];

const CAMINOS_MAYORES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];

export const ESTILO_MAPA: StyleSpecification = {
  version: 8,
  name: 'roya-base-openfreemap',
  glyphs: GLYPHS_URL,
  sources: {
    [FUENTE_BASE]: { type: 'vector', url: FUENTE_BASE_URL, attribution: ATRIBUCION_MAPA },
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': COLOR_FONDO } },
    {
      id: 'base-cobertura',
      type: 'fill',
      source: FUENTE_BASE,
      'source-layer': 'landcover',
      paint: {
        'fill-color': [
          'match',
          ['get', 'class'],
          'wood',
          '#C9D9B8',
          'wetland',
          '#D4E2D6',
          ['farmland', 'grass'],
          '#DDE6C9',
          '#E2E8D8',
        ],
        'fill-opacity': 0.8,
      },
    },
    {
      id: 'base-uso-suelo',
      type: 'fill',
      source: FUENTE_BASE,
      'source-layer': 'landuse',
      filter: ['in', ['get', 'class'], ['literal', ['residential', 'farmland', 'industrial', 'commercial']]],
      paint: { 'fill-color': ['match', ['get', 'class'], 'farmland', '#DDE6C9', '#E4E2DA'], 'fill-opacity': 0.7 },
    },
    {
      id: 'base-agua',
      type: 'fill',
      source: FUENTE_BASE,
      'source-layer': 'water',
      paint: { 'fill-color': '#A9C9DF' },
    },
    {
      id: 'base-cursos-agua',
      type: 'line',
      source: FUENTE_BASE,
      'source-layer': 'waterway',
      paint: { 'line-color': '#A9C9DF', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 2.5] },
    },
    {
      id: 'base-edificios',
      type: 'fill',
      source: FUENTE_BASE,
      'source-layer': 'building',
      minzoom: 14,
      paint: { 'fill-color': '#D8D3CB', 'fill-opacity': 0.8 },
    },
    {
      id: 'base-caminos-menores',
      type: 'line',
      source: FUENTE_BASE,
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'track']]],
      paint: {
        'line-color': '#FFFFFF',
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.5, 18, 6],
      },
    },
    {
      id: 'base-caminos-mayores',
      type: 'line',
      source: FUENTE_BASE,
      'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', CAMINOS_MAYORES]],
      paint: {
        'line-color': '#F6E7B5',
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.8, 18, 12],
      },
    },
    {
      id: 'base-nombres-lugares',
      type: 'symbol',
      source: FUENTE_BASE,
      'source-layer': 'place',
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'hamlet']]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:es'], ['get', 'name']],
        'text-font': FUENTE_TEXTO,
        'text-size': ['match', ['get', 'class'], 'city', 15, 'town', 14, 12],
      },
      paint: { 'text-color': '#334155', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.5 },
    },
  ],
};

/** Ids de las capas de la base: las capas propias se agregan después y quedan encima. */
export const CAPAS_BASE = ESTILO_MAPA.layers.map((c) => c.id);
