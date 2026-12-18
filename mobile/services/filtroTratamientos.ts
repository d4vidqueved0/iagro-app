/**
 * Búsqueda y filtros de Gestión (QA 2026-12): lógica pura, sin datos ni UI, probada aparte.
 * La búsqueda ignora mayúsculas y tildes («fungicida» encuentra «Fungicída»).
 */
import type { TratamientoConPredio } from '@/db/repositories/pestanas';
import type { EstadoTratamiento, PlaguicidaSag } from '@/types/fase8';

export type FiltroEstadoTratamiento = 'vigentes' | 'por_aplicar' | 'aplicados' | 'cerrados';

export const ETIQUETA_FILTRO_TRATAMIENTO: Record<FiltroEstadoTratamiento, string> = {
  vigentes: 'Vigentes',
  por_aplicar: 'Por aplicar',
  aplicados: 'Aplicados',
  cerrados: 'Anulados y previos',
};

const ESTADOS: Record<FiltroEstadoTratamiento, readonly EstadoTratamiento[]> = {
  vigentes: ['prescrito', 'aplicado'],
  por_aplicar: ['prescrito'],
  aplicados: ['aplicado'],
  cerrados: ['anulado', 'historico'],
};

/** Minúsculas y sin tildes, para comparar lo que escribe el usuario. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function contiene(campos: readonly (string | null | undefined)[], consulta: string): boolean {
  const q = normalizar(consulta);
  if (q === '') return true;
  return campos.some((c) => c !== null && c !== undefined && normalizar(c).includes(q));
}

export function filtrarTratamientos(
  lista: readonly TratamientoConPredio[],
  filtro: { texto: string; estado: FiltroEstadoTratamiento },
): TratamientoConPredio[] {
  const estados = ESTADOS[filtro.estado];
  return lista.filter(
    (t) =>
      estados.includes(t.estado) &&
      contiene([t.nombre_comercial_snap, t.producto, t.ingrediente_activo_snap, t.predio_nombre, t.numero_registro_sag_snap], filtro.texto),
  );
}

export function filtrarCatalogo(lista: readonly PlaguicidaSag[], texto: string): PlaguicidaSag[] {
  return lista.filter((p) => contiene([p.nombre_comercial, p.ingrediente_activo, p.numero_registro_sag], texto));
}
