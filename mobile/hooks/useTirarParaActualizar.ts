/**
 * «Tirar para actualizar» de las listas: el indicador gira solo cuando el usuario tiró la lista,
 * no en las sincronizaciones automáticas (al abrir la app, al reconectar o al reintentar), que
 * lo hacían aparecer y desaparecer solo (QA 2026-12: recargas y parpadeos).
 */
import { useCallback, useState } from 'react';

import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useSync } from '@/hooks/useSync';

export function useTirarParaActualizar(): { refreshing: boolean; onRefresh: (() => void) | undefined } {
  const { sincronizando, sincronizar } = useSync();
  const { isOnline } = useNetworkStatus();
  const [tirando, setTirando] = useState(false);
  const onRefresh = useCallback(() => {
    setTirando(true);
    sincronizar().finally(() => setTirando(false));
  }, [sincronizar]);
  return { refreshing: tirando && sincronizando, onRefresh: isOnline ? onRefresh : undefined };
}
