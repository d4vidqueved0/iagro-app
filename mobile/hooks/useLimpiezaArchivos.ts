/**
 * Barrido al entrar a la app (CLAUDE.md §5.2): elimina imágenes en claro que hayan
 * quedado en caché y archivos `.enc` sin fila en `fotografias` (formularios abandonados
 * o la app cerrada a mitad de captura). Se ejecuta antes de abrir cualquier formulario.
 */
import { useEffect } from 'react';

import { listRutasLocalesDeFotos } from '@/db/repositories/observaciones';
import { useDatabase } from '@/hooks/useDatabase';
import { limpiarHuerfanas, limpiarTemporales } from '@/services/photoStorage';

export function useLimpiezaArchivos(): void {
  const { db } = useDatabase();

  useEffect(() => {
    let activo = true;
    try {
      limpiarTemporales();
    } catch (error) {
      console.warn('No se pudo limpiar la caché de imágenes', error);
    }
    listRutasLocalesDeFotos(db)
      .then((registradas) => {
        if (activo) limpiarHuerfanas(registradas);
      })
      .catch((error: unknown) => console.warn('No se pudieron limpiar evidencias huérfanas', error));
    return () => {
      activo = false;
    };
  }, [db]);
}
