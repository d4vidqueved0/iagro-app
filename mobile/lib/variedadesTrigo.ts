/**
 * Catálogo cerrado de variedades de trigo (skill agritech-ui-design: nada de texto libre para
 * listas cerradas). «Otra variedad» abre un campo de texto para las que no están en la lista;
 * en la base de datos se sigue guardando solo el nombre (string), nunca el literal de la opción.
 *
 * Desde la migración 11 la variedad es obligatoria en subparcelas y observaciones: el selector ya no
 * ofrece «Sin especificar». Las filas migradas sin dato guardan `VARIEDAD_SIN_DATO`.
 */
import type { OpcionSelect } from '@/components/ui/select';

export const VARIEDADES_TRIGO = [
  'Kipa-INIA',
  'Pantera-INIA',
  'Pandora-INIA',
  'Dollinco-INIA',
  'Puelche-INIA',
  'Rocky-INIA',
  'Chevignon',
  'Maxwell',
  'Biscay',
] as const;

export const OTRA_VARIEDAD = 'Otra variedad';
/** Texto visible de una variedad sin dato. */
export const SIN_VARIEDAD = 'Sin especificar';
/** Valor guardado en las filas migradas sin variedad (Supabase y SQLite, migración 11). */
export const VARIEDAD_SIN_DATO = 'sin_especificar';

export const OPCIONES_VARIEDAD: readonly OpcionSelect[] = [
  ...VARIEDADES_TRIGO.map((v) => ({ value: v, label: v })),
  { value: OTRA_VARIEDAD, label: OTRA_VARIEDAD },
];

export interface VariedadSeparada {
  /** Opción del selector, o null si no hay variedad. */
  seleccion: string | null;
  /** Texto escrito con «Otra variedad»; vacío en otro caso. */
  personalizada: string;
}

/** Traduce el valor guardado al estado del selector (+ texto si está fuera de la lista). */
export function separarVariedad(valor: string): VariedadSeparada {
  const limpio = valor.trim();
  if (limpio === '' || limpio === SIN_VARIEDAD || limpio === VARIEDAD_SIN_DATO) return { seleccion: null, personalizada: '' };
  if (limpio === OTRA_VARIEDAD) return { seleccion: OTRA_VARIEDAD, personalizada: '' };
  const enLista = VARIEDADES_TRIGO.find((v) => v.toLowerCase() === limpio.toLowerCase());
  if (enLista !== undefined) return { seleccion: enLista, personalizada: '' };
  return { seleccion: OTRA_VARIEDAD, personalizada: valor };
}

/** Valor a guardar: el nombre elegido, el texto escrito con «Otra variedad» o ''. */
export function unirVariedad(seleccion: string | null, personalizada: string): string {
  if (seleccion === null || seleccion === SIN_VARIEDAD) return '';
  if (seleccion === OTRA_VARIEDAD) return personalizada.trim() === OTRA_VARIEDAD ? '' : personalizada;
  return seleccion;
}

/** Texto visible de una variedad guardada (`'sin_especificar'` → «Sin especificar»). */
export function etiquetaVariedad(valor: string | null | undefined): string {
  const limpio = valor?.trim() ?? '';
  return limpio === '' || limpio === VARIEDAD_SIN_DATO ? SIN_VARIEDAD : limpio;
}

/** Variedad elegida de verdad (no vacía ni la marca de filas migradas). */
export function esVariedadValida(valor: string | null | undefined): valor is string {
  const limpio = valor?.trim() ?? '';
  return limpio !== '' && limpio !== VARIEDAD_SIN_DATO && limpio !== SIN_VARIEDAD;
}
