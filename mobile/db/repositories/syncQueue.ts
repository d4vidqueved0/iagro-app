import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { tablaLocal } from '@/services/sync/fase8';
import type { EntidadCola, SyncOperacion, SyncQueueItem } from '@/types/local';

/** Columnas solo locales que nunca viajan al servidor. */
const COLUMNAS_LOCALES = new Set(['sync_status', 'synced_at', 'local_path']);

/** Orden referencial de envío (SPEC §Fase 3 y §Fase 8). */
export const ORDEN_ENTIDADES: readonly EntidadCola[] = [
  'predios',
  'subparcelas',
  'observaciones',
  'fotografias',
  'tratamientos',
  'predicciones_ia',
  'dictamenes',
  'prescripciones',
  'anulaciones',
  'aplicaciones',
  'alertas_roya',
  'anulaciones_alerta',
];
const ORDEN_SQL = `CASE entidad ${ORDEN_ENTIDADES.map((e, i) => `WHEN '${e}' THEN ${i}`).join(' ')} END`;
/**
 * Primero todos los upserts (orden referencial); después los borrados, de hijos a padres.
 * Un borrado nunca espera a otra entidad: en Supabase la cascada elimina los descendientes.
 */
const ORDEN_COLA_SQL = `CASE operacion WHEN 'upsert' THEN ${ORDEN_SQL} ELSE 100 - ${ORDEN_SQL} END`;

/** Convierte una fila local en el payload espejo de Supabase (lat/lng se convierten al enviar). */
export function filaAPayload(fila: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fila).filter(([col]) => !COLUMNAS_LOCALES.has(col)));
}

/** Operaciones que aún no se confirmaron en el servidor (cualquier estado en cola). */
export async function countPendientes(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM sync_queue;');
  return row?.n ?? 0;
}

/**
 * Encola (o reemplaza) la operación para una entidad. La restricción
 * UNIQUE(entidad, entidad_id, operacion) mantiene una sola entrada por registro y
 * `revision` aumenta para que un envío en curso no cierre una versión más nueva.
 */
export async function enqueue(
  db: Pick<SQLiteDatabase, 'runAsync'>,
  entidad: EntidadCola,
  entidadId: string,
  operacion: SyncOperacion,
  payload: Record<string, unknown>,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO sync_queue (id, entidad, entidad_id, operacion, payload)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (entidad, entidad_id, operacion) DO UPDATE SET
       payload = excluded.payload,
       estado = 'pendiente',
       intentos = 0,
       ultimo_error = NULL,
       proximo_intento = NULL,
       bloqueada_por = NULL,
       revision = sync_queue.revision + 1;`,
    randomUUID(),
    entidad,
    entidadId,
    operacion,
    JSON.stringify(payload),
  );
}

/** Entradas que quedaron `en_proceso` por un cierre abrupto vuelven a la cola. */
export async function recuperarEnProceso(db: TxDatabase): Promise<void> {
  await db.runAsync("UPDATE sync_queue SET estado = 'pendiente' WHERE estado = 'en_proceso';");
}

/** Pendientes cuya espera ya venció, en orden referencial y de creación. */
export function listarListas(db: TxDatabase, now: Date): Promise<SyncQueueItem[]> {
  return db.getAllAsync<SyncQueueItem>(
    `SELECT * FROM sync_queue
     WHERE estado = 'pendiente' AND (proximo_intento IS NULL OR proximo_intento <= ?)
     ORDER BY ${ORDEN_COLA_SQL}, created_at, rowid;`,
    now.toISOString(),
  );
}

/**
 * Primera entidad de `ids` que sigue en la cola (aún no confirmada en el servidor), sin contar
 * la propia entrada (`excluirId`): una aplicación comparte `entidad_id` con su prescripción.
 */
export async function primeraNoSincronizada(
  db: TxDatabase,
  ids: readonly string[],
  excluirId: string | null = null,
): Promise<string | null> {
  for (const id of ids) {
    const row = await db.getFirstAsync<{ n: number }>(
      'SELECT count(*) AS n FROM sync_queue WHERE entidad_id = ? AND id IS NOT ?;',
      id,
      excluirId,
    );
    if ((row?.n ?? 0) > 0) return id;
  }
  return null;
}

export async function marcarEnProceso(db: TxDatabase, item: SyncQueueItem): Promise<boolean> {
  const r = await db.runAsync(
    "UPDATE sync_queue SET estado = 'en_proceso' WHERE id = ? AND revision = ?;",
    item.id,
    item.revision,
  );
  return r.changes === 1;
}

/**
 * Cierra la entrada tras la confirmación del servidor. Solo marca el registro local como
 * sincronizado si la revisión no cambió durante el envío; si cambió, la entrada sigue
 * pendiente con el payload nuevo. Devuelve `true` si cerró.
 */
export async function cerrarEntrada(
  db: TxDatabase,
  item: SyncQueueItem,
  now: Date,
  storagePath: string | null = null,
): Promise<boolean> {
  return runInTransaction(db, async (txn) => {
    const r = await txn.runAsync(
      'DELETE FROM sync_queue WHERE id = ? AND revision = ?;',
      item.id,
      item.revision,
    );
    if (r.changes !== 1) return false;
    // Un borrado confirmado no tiene fila local que marcar: ya se eliminó al encolarlo.
    if (item.operacion === 'delete') return true;
    // `tablaLocal` traduce la entidad (lista fija del CHECK de sync_queue) a su tabla.
    if (item.entidad === 'fotografias' && storagePath !== null) {
      await txn.runAsync(
        "UPDATE fotografias SET sync_status = 'synced', synced_at = ?, storage_path = ? WHERE id = ?;",
        now.toISOString(),
        storagePath,
        item.entidad_id,
      );
    } else {
      await txn.runAsync(
        `UPDATE ${tablaLocal(item.entidad)} SET sync_status = 'synced', synced_at = ? WHERE id = ?;`,
        now.toISOString(),
        item.entidad_id,
      );
    }
    return true;
  });
}

export async function reprogramar(
  db: TxDatabase,
  item: SyncQueueItem,
  error: string,
  proximo: Date,
): Promise<void> {
  await db.runAsync(
    `UPDATE sync_queue SET estado = 'pendiente', intentos = intentos + 1, ultimo_error = ?,
       proximo_intento = ?, bloqueada_por = NULL
     WHERE id = ? AND revision = ?;`,
    error,
    proximo.toISOString(),
    item.id,
    item.revision,
  );
}

export async function marcarBloqueada(db: TxDatabase, item: SyncQueueItem, padre: string): Promise<void> {
  await db.runAsync(
    "UPDATE sync_queue SET estado = 'pendiente', bloqueada_por = ? WHERE id = ? AND revision = ?;",
    padre,
    item.id,
    item.revision,
  );
}

/** Devuelve la entrada a `pendiente` sin contar intento (p. ej. se cortó la red). */
export async function liberar(db: TxDatabase, item: SyncQueueItem): Promise<void> {
  await db.runAsync(
    "UPDATE sync_queue SET estado = 'pendiente' WHERE id = ? AND estado = 'en_proceso';",
    item.id,
  );
}

export async function marcarError(db: TxDatabase, item: SyncQueueItem, error: string): Promise<void> {
  await runInTransaction(db, async (txn) => {
    const r = await txn.runAsync(
      `UPDATE sync_queue SET estado = 'error', intentos = intentos + 1, ultimo_error = ?
       WHERE id = ? AND revision = ?;`,
      error,
      item.id,
      item.revision,
    );
    if (r.changes === 1) {
      await txn.runAsync(
        `UPDATE ${tablaLocal(item.entidad)} SET sync_status = 'error' WHERE id = ?;`,
        item.entidad_id,
      );
    }
  });
}

export function listarErrores(db: TxDatabase): Promise<SyncQueueItem[]> {
  return db.getAllAsync<SyncQueueItem>(
    `SELECT * FROM sync_queue WHERE estado = 'error' ORDER BY ${ORDEN_COLA_SQL}, created_at;`,
  );
}

/** Reintento manual de las entradas con error permanente. */
export async function reintentarErrores(db: TxDatabase): Promise<void> {
  await db.runAsync(
    `UPDATE sync_queue SET estado = 'pendiente', proximo_intento = NULL, bloqueada_por = NULL
     WHERE estado = 'error';`,
  );
}
