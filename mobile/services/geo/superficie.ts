/**
 * Superficie del predio: el área de su LÍMITE (obligatorio, `@turf/area`), igual que
 * `predios_resumen.superficie_limite_ha` en Supabase. Las subparcelas cubren parte o todo el
 * límite; su suma (`superficie_calculada_ha`) se muestra como cobertura. La superficie declarada
 * solo da el tamaño de la forma inicial del límite (y es el respaldo de un predio antiguo sin él).
 */
import { calcularArea, formatearHectareas, parsearGeometria } from '@/services/geo/poligono';

export function superficieCalculadaHa(subparcelas: readonly { area_hectareas: number }[]): number {
  return subparcelas.reduce((suma, s) => suma + s.area_hectareas, 0);
}

/** Área del límite en ha, o null si no hay límite o no se puede leer. */
export function superficieLimiteHa(limiteGeojson: string | null): number | null {
  if (limiteGeojson === null) return null;
  try {
    return calcularArea(parsearGeometria(limiteGeojson)).ha;
  } catch {
    return null;
  }
}

/** «10,00 ha · 4,20 ha en subparcelas», o el respaldo si el predio no tiene límite. */
export function textoSuperficiePredio(
  limiteGeojson: string | null,
  superficieDeclaradaHa: number | null,
  subparcelas: readonly { area_hectareas: number }[],
): string {
  const enSubparcelas = superficieCalculadaHa(subparcelas);
  const limite = superficieLimiteHa(limiteGeojson);
  const cobertura = enSubparcelas > 0 ? `${formatearHectareas(enSubparcelas)} en subparcelas` : 'sin subparcelas';
  if (limite !== null) return `${formatearHectareas(limite)} · ${cobertura}`;
  if (superficieDeclaradaHa !== null && superficieDeclaradaHa > 0) {
    return `${formatearHectareas(superficieDeclaradaHa)} declaradas · ${cobertura}`;
  }
  return enSubparcelas > 0 ? `${formatearHectareas(enSubparcelas)} en subparcelas` : 'Superficie sin registrar';
}
