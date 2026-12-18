/**
 * Apertura de la base local cifrada con SQLCipher (CLAUDE.md §5.1).
 *
 * `PRAGMA key` NO falla si SQLCipher no está compilado (p. ej. en Expo Go), por eso se
 * verifica obligatoriamente `PRAGMA cipher_version;` y se aborta si viene vacío.
 */
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { runMigrations } from '@/db/migrations';
import { cargarSemillaCatalogo } from '@/db/repositories/catalogo';
import { getOrCreateDbKey, isValidHexKey, rotateDbKey } from '@/services/dbKey';

export const DB_NAME = 'roya.db';

export class SqlCipherUnavailableError extends Error {
  constructor() {
    super(
      'SQLCipher no está activo (PRAGMA cipher_version vacío). Usa un Development Build ' +
        '(npx expo run:android); Expo Go no soporta la base cifrada.',
    );
    this.name = 'SqlCipherUnavailableError';
  }
}

export class DatabaseKeyMismatchError extends Error {
  constructor(cause: unknown) {
    super('La llave guardada no abre la base local cifrada.', { cause });
    this.name = 'DatabaseKeyMismatchError';
  }
}

export interface OpenedDatabase {
  db: SQLiteDatabase;
  cipherVersion: string;
  schemaVersion: number;
}

async function closeQuietly(db: SQLiteDatabase): Promise<void> {
  try {
    await db.closeAsync();
  } catch {
    // La base ya estaba cerrada o inutilizable; no hay nada más que liberar.
  }
}

/** Ejecuta `PRAGMA cipher_version;` y devuelve la versión o lanza si SQLCipher no está activo. */
export async function verifyCipher(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<string> {
  const row = await db.getFirstAsync<{ cipher_version: string | null }>('PRAGMA cipher_version;');
  const version = row?.cipher_version?.trim() ?? '';
  if (version === '') {
    throw new SqlCipherUnavailableError();
  }
  return version;
}

export async function openEncryptedDatabase(): Promise<OpenedDatabase> {
  const key = await getOrCreateDbKey();
  if (!isValidHexKey(key)) {
    throw new Error('Llave de base de datos con formato inválido.');
  }

  const db = await openDatabaseAsync(DB_NAME);
  try {
    // La llave es hex validado (sin comillas), por lo que la interpolación es segura.
    await db.execAsync(`PRAGMA key = "x'${key}'";`);
    const cipherVersion = await verifyCipher(db);

    try {
      // Primera lectura real: falla si la llave no corresponde al archivo.
      await db.getFirstAsync('SELECT count(*) AS n FROM sqlite_master;');
    } catch (error) {
      throw new DatabaseKeyMismatchError(error);
    }

    await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    const schemaVersion = await runMigrations(db);
    // Réplica de solo lectura del catálogo SAG: la semilla verificada, si aún está vacía.
    await cargarSemillaCatalogo(db);
    return { db, cipherVersion, schemaVersion };
  } catch (error) {
    await closeQuietly(db);
    throw error;
  }
}

/**
 * Elimina la base local, rota la llave y la vuelve a crear vacía.
 * Solo debe llamarse sin operaciones pendientes en `sync_queue` (o si la base es ilegible).
 */
export async function resetEncryptedDatabase(current: SQLiteDatabase | null): Promise<OpenedDatabase> {
  if (current !== null) {
    await closeQuietly(current);
  }
  try {
    await deleteDatabaseAsync(DB_NAME);
  } catch {
    // No existía el archivo.
  }
  await rotateDbKey();
  return openEncryptedDatabase();
}
