/**
 * Observaciones pendientes de dictamen del agrónomo, para el círculo de la pestaña Gestión.
 * Se recalcula tras cada sincronización (`version`).
 */
import { useCallback } from 'react';

import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { contarPorRevisar } from '@/services/avisosRevision';

export function useConteoPorRevisar(activo: boolean): number {
  const { db } = useDatabase();
  const userId = useUserId();
  const { version } = useSync();
  const query = useCallback(async () => {
    void version;
    return activo ? contarPorRevisar(db, userId) : 0;
  }, [db, userId, version, activo]);
  const { state } = useLocalQuery(query);
  return state.status === 'ready' ? state.data : 0;
}
