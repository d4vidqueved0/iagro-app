/**
 * Transacciones sobre la MISMA conexión cifrada.
 *
 * `withExclusiveTransactionAsync` de expo-sqlite abre una conexión nativa nueva que no
 * recibe `PRAGMA key` (ni `foreign_keys`), por lo que no puede leer la base SQLCipher.
 * Aquí se usa `BEGIN IMMEDIATE` en la conexión ya desbloqueada y se serializan las
 * transacciones en JS para que dos escrituras no se intercalen.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

export type TxDatabase = Pick<SQLiteDatabase, 'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync'>;

const colas = new WeakMap<object, Promise<unknown>>();

export async function runInTransaction<T>(
  db: TxDatabase,
  task: (txn: TxDatabase) => Promise<T>,
): Promise<T> {
  const previa = colas.get(db) ?? Promise.resolve();
  const actual = previa
    .catch(() => undefined)
    .then(async () => {
      await db.execAsync('BEGIN IMMEDIATE;');
      try {
        const result = await task(db);
        await db.execAsync('COMMIT;');
        return result;
      } catch (error) {
        try {
          await db.execAsync('ROLLBACK;');
        } catch {
          // SQLite ya revirtió la transacción; se conserva el error original.
        }
        throw error;
      }
    });
  colas.set(db, actual);
  return actual;
}
