/**
 * Rol del usuario en un predio según la réplica local (Fase 8): `dueno`, `agronomo` o `null`. Decide qué acciones se muestran; las reglas reales las aplican el repositorio local,
 * FastAPI y Postgres.
 */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { rolEnPredio, type RolAcceso } from '@/db/repositories/acceso';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useSync } from '@/hooks/useSync';

export function useRolPredio(predioId: string | null | undefined): RolAcceso | null {
  const { db } = useDatabase();
  const userId = useUserId();
  const { version } = useSync();
  const [rol, setRol] = useState<RolAcceso | null>(null);

  useFocusEffect(
    useCallback(() => {
      let activo = true;
      void version;
      if (!predioId) {
        setRol(null);
        return undefined;
      }
      rolEnPredio(db, userId, predioId)
        .then((r) => {
          if (activo) setRol(r);
        })
        .catch(() => {
          if (activo) setRol(null);
        });
      return () => {
        activo = false;
      };
    }, [db, userId, predioId, version]),
  );
  return rol;
}
