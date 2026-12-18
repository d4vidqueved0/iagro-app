/**
 * Reglas de propiedad de la base local y de cierre de sesión:
 * - Un mismo dispositivo guarda datos de un solo usuario (`app_meta.owner_user_id`).
 * - Si entra otro usuario y no hay pendientes, la base se borra y se rota la llave.
 * - Si hay operaciones sin sincronizar, no se permite cerrar sesión ni cambiar de usuario.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { getOwner, setOwner } from '@/db/repositories/meta';
import { countPendientes } from '@/db/repositories/syncQueue';

type OwnershipDb = Pick<SQLiteDatabase, 'getFirstAsync' | 'runAsync'>;

export type OwnershipResult =
  | { kind: 'ok' }
  | { kind: 'reset' }
  | { kind: 'blocked'; pendientes: number };

export async function ensureOwner(
  db: OwnershipDb,
  userId: string,
  resetDatabase: () => Promise<OwnershipDb>,
): Promise<OwnershipResult> {
  const owner = await getOwner(db);
  if (owner === userId) return { kind: 'ok' };

  if (owner === null) {
    await setOwner(db, userId);
    return { kind: 'ok' };
  }

  const pendientes = await countPendientes(db);
  if (pendientes > 0) return { kind: 'blocked', pendientes };

  const fresh = await resetDatabase();
  await setOwner(fresh, userId);
  return { kind: 'reset' };
}

export type SignOutCheck = { allowed: true } | { allowed: false; pendientes: number };

export async function canSignOut(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<SignOutCheck> {
  const pendientes = await countPendientes(db);
  return pendientes > 0 ? { allowed: false, pendientes } : { allowed: true };
}
