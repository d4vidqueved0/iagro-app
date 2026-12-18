/**
 * Datos derivados de un tratamiento para la UI. `producto_mostrado` viene de la vista
 * `tratamientos_v` (migración 11): la copia fija del catálogo en las prescripciones y el producto
 * declarado en los registros `historico`.
 */
import { formatearHectareas } from '@/services/geo/poligono';
import type { TratamientoLocal, TratamientoVista } from '@/types/local';

export type TratamientoConVista = TratamientoLocal & Partial<
  Pick<TratamientoVista, 'producto_mostrado' | 'subparcela_nombre' | 'subparcela_area_hectareas'>
>;

export function productoMostrado(t: TratamientoConVista): string {
  return t.producto_mostrado ?? t.nombre_comercial_snap ?? t.producto ?? 'Tratamiento';
}

/** «Lote 1 · 2,00 ha», o null si el tratamiento no está ligado a una subparcela. */
export function subparcelaMostrada(t: TratamientoConVista): string | null {
  if (t.subparcela_nombre == null) return null;
  return t.subparcela_area_hectareas == null
    ? t.subparcela_nombre
    : `${t.subparcela_nombre} · ${formatearHectareas(t.subparcela_area_hectareas)}`;
}
