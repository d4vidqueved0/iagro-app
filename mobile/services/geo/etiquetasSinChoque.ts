/**
 * Elige qué etiquetas del mapa 3D se muestran sin superponerse (QA fase 5, hallazgo 4).
 *
 * Las etiquetas son vistas RN (`Marker`): MapLibre no detecta choques entre ellas como lo hace con
 * las capas `symbol`. Con la posición en pantalla de cada etiqueta (centrada en su subparcela) y
 * su tamaño, se colocan de mayor a menor prioridad y se omite la que choca con una ya colocada.
 */

export interface CajaEtiqueta {
  id: string;
  /** Centro de la etiqueta en píxeles de pantalla. */
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** Mayor = se coloca antes (la seleccionada, luego las subparcelas más grandes). */
  prioridad: number;
}

/** Separación mínima entre etiquetas, en píxeles. */
export const MARGEN_ETIQUETAS_PX = 4;

function chocan(a: CajaEtiqueta, b: CajaEtiqueta, margen: number): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < a.ancho + b.ancho + margen * 2 &&
    Math.abs(a.y - b.y) * 2 < a.alto + b.alto + margen * 2
  );
}

/** Ids de las etiquetas que se muestran. A igual prioridad decide el id, para que sea estable. */
export function etiquetasSinChoque(
  cajas: readonly CajaEtiqueta[],
  margen: number = MARGEN_ETIQUETAS_PX,
): Set<string> {
  const orden = [...cajas].sort((a, b) => b.prioridad - a.prioridad || a.id.localeCompare(b.id));
  const colocadas: CajaEtiqueta[] = [];
  for (const caja of orden) {
    if (!colocadas.some((otra) => chocan(caja, otra, margen))) colocadas.push(caja);
  }
  return new Set(colocadas.map((c) => c.id));
}
