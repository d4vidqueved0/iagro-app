/**
 * Proveedor de la base local cifrada. Se abre una sola vez al arrancar la app y
 * verifica SQLCipher (`PRAGMA cipher_version;`) antes de exponer la conexión.
 */
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { openEncryptedDatabase, resetEncryptedDatabase, type OpenedDatabase } from '@/db/database';
import { rotatePhotoKey } from '@/services/photoKey';
import { purgarEvidencias } from '@/services/photoStorage';

type DatabaseState =
  | { status: 'loading' }
  | ({ status: 'ready' } & OpenedDatabase)
  | { status: 'error'; error: Error };

interface DatabaseContextValue {
  state: DatabaseState;
  /** Borra la base, rota la llave y devuelve la nueva conexión vacía. */
  reset: () => Promise<SQLiteDatabase>;
  retry: () => void;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DatabaseState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const dbRef = useRef<SQLiteDatabase | null>(null);

  useEffect(() => {
    let cancelled = false;
    openEncryptedDatabase()
      .then((opened) => {
        if (cancelled) {
          void opened.db.closeAsync();
          return;
        }
        dbRef.current = opened.db;
        setState({ status: 'ready', ...opened });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', error: toError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Libera la conexión al desmontar el proveedor.
  useEffect(
    () => () => {
      void dbRef.current?.closeAsync();
      dbRef.current = null;
    },
    [],
  );

  // No pasa por 'loading': así los proveedores hijos (sesión) no se desmontan durante el reinicio.
  const reset = useCallback(async () => {
    try {
      const opened = await resetEncryptedDatabase(dbRef.current);
      // Las fotos cifradas pertenecían a la base eliminada: se borran y se rota su llave.
      purgarEvidencias();
      await rotatePhotoKey();
      dbRef.current = opened.db;
      setState({ status: 'ready', ...opened });
      return opened.db;
    } catch (error) {
      dbRef.current = null;
      setState({ status: 'error', error: toError(error) });
      throw error;
    }
  }, []);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(() => ({ state, reset, retry }), [state, reset, retry]);
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabaseContext(): DatabaseContextValue {
  const ctx = useContext(DatabaseContext);
  if (ctx === null) {
    throw new Error('useDatabaseContext debe usarse dentro de <DatabaseProvider>.');
  }
  return ctx;
}

/** Conexión lista; solo usar en pantallas montadas cuando la base ya está abierta. */
export function useDatabase(): OpenedDatabase {
  const { state } = useDatabaseContext();
  if (state.status !== 'ready') {
    throw new Error('La base local aún no está disponible.');
  }
  return { db: state.db, cipherVersion: state.cipherVersion, schemaVersion: state.schemaVersion };
}
