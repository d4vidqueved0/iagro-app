/**
 * Dictámenes nuevos del dueño (aún sin abrir), para el círculo de la pestaña Observaciones
 * (Mejoras V3). Se recalcula tras cada sincronización (`version`) y al volver a las pestañas, así
 * baja en cuanto se abre la observación.
 */
import { useCallback } from 'react';

import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { contarDictamenesNuevos } from '@/services/dictamenesVistos';

export function useConteoDictamenesNuevos(activo: boolean): number {
  const { db } = useDatabase();
  const userId = useUserId();
  const { version } = useSync();
  const query = useCallback(async () => {
    void version;
    return activo ? contarDictamenesNuevos(db, userId) : 0;
  }, [db, userId, version, activo]);
  const { state } = useLocalQuery(query);
  return state.status === 'ready' ? state.data : 0;
}
