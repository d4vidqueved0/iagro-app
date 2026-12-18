import type { SQLiteDatabase } from 'expo-sqlite';

import { getUserVersion } from '@/db/migrations';
import { ENTIDADES_SINCRONIZABLES, type EntidadSincronizable } from '@/types/local';

const OWNER_KEY = 'owner_user_id';

export async function getOwner(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<string | null> {
  const row = await db.getFirstAsync<{ valor: string | null }>(
    'SELECT valor FROM app_meta WHERE clave = ?;',
    OWNER_KEY,
  );
  return row?.valor ?? null;
}

export async function setOwner(db: Pick<SQLiteDatabase, 'runAsync'>, userId: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_meta (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor;',
    OWNER_KEY,
    userId,
  );
}

/** Valor libre de `app_meta` (preferencias y marcas locales que no se sincronizan). */
export async function getMeta(db: Pick<SQLiteDatabase, 'getFirstAsync'>, clave: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ valor: string | null }>('SELECT valor FROM app_meta WHERE clave = ?;', clave);
  return row?.valor ?? null;
}

export async function setMeta(db: Pick<SQLiteDatabase, 'runAsync'>, clave: string, valor: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_meta (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor;',
    clave,
    valor,
  );
}

const ULTIMA_SYNC_KEY = 'ultima_sincronizacion';

/** Fecha ISO de la última descarga completa (`app_meta`); `null` si nunca se sincronizó. */
export async function getUltimaSincronizacion(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<string | null> {
  const row = await db.getFirstAsync<{ valor: string | null }>(
    'SELECT valor FROM app_meta WHERE clave = ?;',
    ULTIMA_SYNC_KEY,
  );
  return row?.valor ?? null;
}

export async function setUltimaSincronizacion(db: Pick<SQLiteDatabase, 'runAsync'>, fechaIso: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_meta (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor;',
    ULTIMA_SYNC_KEY,
    fechaIso,
  );
}

export interface DiagnosticoLocal {
  schemaVersion: number;
  conteos: Record<EntidadSincronizable | 'sync_queue', number>;
}

export async function getDiagnostico(db: SQLiteDatabase): Promise<DiagnosticoLocal> {
  const tablas = [...ENTIDADES_SINCRONIZABLES, 'sync_queue'] as const;
  const conteos = {} as Record<(typeof tablas)[number], number>;
  for (const tabla of tablas) {
    // `tabla` proviene de una lista fija, no de entrada del usuario.
    const row = await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM ${tabla};`);
    conteos[tabla] = row?.n ?? 0;
  }
  return { schemaVersion: await getUserVersion(db), conteos };
}
