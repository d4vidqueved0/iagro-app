/** Título de la pestaña Gestión según el rol global (`perfiles.rol`). */
export function tituloGestion(esAgronomo: boolean): string {
  return esAgronomo ? 'Revisión y catálogo SAG' : 'Tratamientos vigentes';
}
