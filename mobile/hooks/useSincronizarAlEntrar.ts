/**
 * Al entrar a una pestaña (Inicio, Observaciones, Gestión) se sincroniza si la última
 * sincronización empezó hace más de 30 s: las novedades (observaciones nuevas, dictámenes,
 * invitaciones) aparecen sin recargar a mano (QA 2026-12).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useSync } from '@/hooks/useSync';

export function useSincronizarAlEntrar(): void {
  const { sincronizarSiViejo } = useSync();
  useFocusEffect(
    useCallback(() => {
      // Opcional: algunas pruebas simulan `useSync` con un contexto parcial.
      sincronizarSiViejo?.();
    }, [sincronizarSiViejo]),
  );
}
