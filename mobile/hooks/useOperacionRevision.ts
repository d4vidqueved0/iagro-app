/**
 * Ejecuta una operación offline de la Fase 8 (dictamen, prescripción o aplicación), muestra el
 * error de validación local y pide sincronizar al terminar.
 */
import { useState } from 'react';

import type { TxDatabase } from '@/db/transaction';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useSync } from '@/hooks/useSync';

export function useOperacionRevision() {
  const { db } = useDatabase();
  const userId = useUserId();
  const { solicitar } = useSync();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ejecutar = async (op: (db: TxDatabase, userId: string) => Promise<unknown>): Promise<boolean> => {
    setGuardando(true);
    setError(null);
    try {
      await op(db, userId);
      solicitar();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setGuardando(false);
    }
  };

  return { guardando, error, ejecutar };
}
