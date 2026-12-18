/**
 * Invitaciones de predios pendientes del agrónomo, según la última sincronización (se revisan
 * en `useSync` con conexión). Alimenta el contador de Cuenta y de su pestaña.
 */
import { useCallback } from 'react';

import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { invitacionesPendientes } from '@/services/avisosInvitaciones';

export function useInvitacionesPendientes(): number {
  const { db } = useDatabase();
  const { version } = useSync();
  const query = useCallback(async () => {
    void version;
    return invitacionesPendientes(db);
  }, [db, version]);
  const { state } = useLocalQuery(query);
  return state.status === 'ready' ? state.data : 0;
}
