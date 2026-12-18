/**
 * Seguimiento temporal de tratamientos (Bloque 3, SPEC R10). Valores fijos espejo de los CHECK
 * de `observaciones` en Supabase y SQLite.
 */
export const TIPOS_REGISTRO = ['deteccion_inicial', 'seguimiento_tratamiento'] as const;
export type TipoRegistro = (typeof TIPOS_REGISTRO)[number];

export const EVOLUCIONES = ['en_mejoria', 'sin_cambios', 'empeorando', 'controlado'] as const;
export type EvolucionObservada = (typeof EVOLUCIONES)[number];

export const ETIQUETA_TIPO_REGISTRO: Record<TipoRegistro, string> = {
  deteccion_inicial: 'Detección inicial',
  seguimiento_tratamiento: 'Control de tratamiento',
};

export const ETIQUETA_EVOLUCION: Record<EvolucionObservada, string> = {
  en_mejoria: 'En mejoría',
  sin_cambios: 'Sin cambios',
  empeorando: 'Empeorando',
  controlado: 'Controlado',
};

/** Ayuda breve para elegir la evolución en terreno. */
export const DESCRIPCION_EVOLUCION: Record<EvolucionObservada, string> = {
  en_mejoria: 'Menos pústulas o lesiones que en el registro anterior.',
  sin_cambios: 'Los síntomas se ven igual que antes.',
  empeorando: 'Más síntomas o avance a hojas nuevas.',
  controlado: 'Sin síntomas activos visibles.',
};

export function esEvolucion(valor: unknown): valor is EvolucionObservada {
  return typeof valor === 'string' && (EVOLUCIONES as readonly string[]).includes(valor);
}
