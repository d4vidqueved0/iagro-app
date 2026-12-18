/**
 * Migraciones locales versionadas con `PRAGMA user_version`.
 * Agregar nuevas migraciones al final; nunca modificar una ya publicada.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { MIGRATION_001_SQL } from '@/db/schema/001_inicial';
import { MIGRATION_002_SQL } from '@/db/schema/002_sync';
import { MIGRATION_003_SQL } from '@/db/schema/003_predicciones';
import { MIGRATION_004_SQL } from '@/db/schema/004_subparcelas';
import { MIGRATION_005_SQL } from '@/db/schema/005_fase8';
import { MIGRATION_006_SQL } from '@/db/schema/006_seguimiento';
import { MIGRATION_007_SQL } from '@/db/schema/007_riesgo_climatico';
import { MIGRATION_008_SQL } from '@/db/schema/008_perfil_contacto';
import { MIGRATION_009_SQL } from '@/db/schema/009_admin_agronomo';
import { MIGRATION_010_SQL } from '@/db/schema/010_paridad';
import { MIGRATION_011_SQL } from '@/db/schema/011_consolidar_cultivo';
import { MIGRATION_012_SQL } from '@/db/schema/012_alerta_roya';
import { MIGRATION_013_SQL } from '@/db/schema/013_limite_predio';
import { runInTransaction, type TxDatabase } from '@/db/transaction';

export interface Migration {
  version: number;
  nombre: string;
  sql: string;
  /**
   * Reconstruye tablas referenciadas por otras: corre con `PRAGMA foreign_keys = OFF` (un `DROP TABLE`
   * con las FK activas borraría en cascada a los hijos) y exige `foreign_key_check` vacío antes del
   * COMMIT. El pragma no cambia dentro de una transacción, por eso lo fija el runner.
   */
  sinClavesForaneas?: boolean;
}

export class MigracionFkError extends Error {
  constructor(version: number, violaciones: number) {
    super(`La migración ${version} deja ${violaciones} referencias inválidas; se revirtió.`);
    this.name = 'MigracionFkError';
  }
}

export const MIGRATIONS: readonly Migration[] = [
  { version: 1, nombre: 'esquema_inicial', sql: MIGRATION_001_SQL },
  { version: 2, nombre: 'sync_revision_reintentos', sql: MIGRATION_002_SQL },
  { version: 3, nombre: 'predicciones_unicas', sql: MIGRATION_003_SQL },
  { version: 4, nombre: 'subparcelas', sql: MIGRATION_004_SQL },
  { version: 5, nombre: 'profesionales_catalogo_sag', sql: MIGRATION_005_SQL },
  { version: 6, nombre: 'seguimiento_tratamientos', sql: MIGRATION_006_SQL },
  { version: 7, nombre: 'riesgo_climatico', sql: MIGRATION_007_SQL },
  { version: 8, nombre: 'perfil_contacto', sql: MIGRATION_008_SQL },
  { version: 9, nombre: 'admin_agronomo', sql: MIGRATION_009_SQL },
  { version: 10, nombre: 'paridad', sql: MIGRATION_010_SQL, sinClavesForaneas: true },
  { version: 11, nombre: 'consolidar_cultivo', sql: MIGRATION_011_SQL, sinClavesForaneas: true },
  { version: 12, nombre: 'alerta_roya', sql: MIGRATION_012_SQL, sinClavesForaneas: true },
  { version: 13, nombre: 'limite_predio', sql: MIGRATION_013_SQL },
];

export type MigratableDatabase = TxDatabase;

export async function getUserVersion(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  return row?.user_version ?? 0;
}

/** Aplica en orden las migraciones pendientes; cada una en su propia transacción. */
export async function runMigrations(
  db: MigratableDatabase,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<number> {
  const ordered = [...migrations].sort((a, b) => a.version - b.version);
  let current = await getUserVersion(db);

  for (const migration of ordered) {
    if (migration.version <= current) continue;
    if (!Number.isInteger(migration.version) || migration.version <= 0) {
      throw new Error(`Versión de migración inválida: ${migration.version}`);
    }
    // Misma conexión cifrada: ver `db/transaction.ts`.
    const aplicar = () =>
      runInTransaction(db, async (txn) => {
        await txn.execAsync(migration.sql);
        if (migration.sinClavesForaneas === true) {
          const violaciones = await txn.getAllAsync<Record<string, unknown>>('PRAGMA foreign_key_check;');
          if (violaciones.length > 0) throw new MigracionFkError(migration.version, violaciones.length);
        }
        await txn.execAsync(`PRAGMA user_version = ${migration.version};`);
      });
    if (migration.sinClavesForaneas === true) {
      await db.execAsync('PRAGMA foreign_keys = OFF;');
      try {
        await aplicar();
      } finally {
        await db.execAsync('PRAGMA foreign_keys = ON;');
      }
    } else {
      await aplicar();
    }
    current = migration.version;
  }
  return current;
}
