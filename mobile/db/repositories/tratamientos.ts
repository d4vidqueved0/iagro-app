import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import type { TratamientoInput } from '@/types/forms';
import type { TratamientoLocal, TratamientoVista } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

/*
 * Las lecturas usan la vista `tratamientos_v` (migración 11): `producto_mostrado` y la subparcela.
 * El agricultor ya no crea tratamientos libres (Fase 8): solo edita sus registros `historico`.
 */

const ORDEN = 'ORDER BY t.fecha_aplicacion DESC, t.created_at DESC';

export function listTratamientosDePredio(
  db: ReadDb,
  userId: string,
  predioId: string,
): Promise<TratamientoVista[]> {
  return db.getAllAsync<TratamientoVista>(
    `SELECT t.* FROM tratamientos_v t WHERE t.predio_id = ? AND ${predioAccesible('t.predio_id')} ${ORDEN};`,
    predioId,
    userId,
  );
}

export function listTratamientosDeObservacion(
  db: ReadDb,
  userId: string,
  observacionId: string,
): Promise<TratamientoVista[]> {
  return db.getAllAsync<TratamientoVista>(
    `SELECT t.* FROM tratamientos_v t
     WHERE t.observacion_id = ? AND ${predioAccesible('t.predio_id')} ${ORDEN};`,
    observacionId,
    userId,
  );
}

export function getTratamiento(
  db: ReadDb,
  userId: string,
  id: string,
): Promise<TratamientoVista | null> {
  return db.getFirstAsync<TratamientoVista>(
    `SELECT t.* FROM tratamientos_v t WHERE t.id = ? AND ${predioAccesible('t.predio_id')};`,
    id,
    userId,
  );
}

async function encolar(txn: TxDatabase, id: string): Promise<void> {
  const fila = await txn.getFirstAsync<TratamientoLocal>('SELECT * FROM tratamientos WHERE id = ?;', id);
  if (fila === null) throw new Error('El tratamiento no se guardó.');
  await enqueue(txn, 'tratamientos', id, 'upsert', filaAPayload(fila));
}

/**
 * Edita un registro `historico` del usuario (Fase 8: las prescripciones son inmutables y solo
 * pasan a `aplicado` con `registrarAplicacionLocal`), lo marca pendiente y lo reencola.
 */
export async function updateTratamiento(
  db: TxDatabase,
  userId: string,
  id: string,
  input: TratamientoInput,
): Promise<void> {
  await runInTransaction(db, async (txn) => {
    const r = await txn.runAsync(
      `UPDATE tratamientos SET observacion_id = ?, producto = ?, ingrediente_activo_snap = ?, dosis = ?,
         fecha_aplicacion = ?, notas = ?, sync_status = 'pending'
       WHERE id = ? AND estado = 'historico'
         AND predio_id IN (SELECT id FROM predios WHERE user_id = ?);`,
      input.observacion_id,
      input.producto,
      input.ingrediente_activo_snap,
      input.dosis,
      input.fecha_aplicacion,
      input.notas,
      id,
      userId,
    );
    if (r.changes !== 1) throw new Error('Tratamiento no encontrado.');
    await encolar(txn, id);
  });
}
