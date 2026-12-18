/**
 * Borrado offline e idempotente (SPEC R1).
 *
 * Cada borrado ocurre en UNA transacción:
 * 1. Verifica que el registro sea del usuario.
 * 2. Reúne las fotos del subárbol: rutas locales (`.enc`, se eliminan tras confirmar la
 *    transacción) y rutas de Storage (se borran en el servidor al sincronizar).
 * 3. Retira de `sync_queue` los upserts pendientes del registro y de sus descendientes:
 *    ya no tiene sentido enviarlos.
 * 4. Desvincula las referencias opcionales (observación → subparcela, tratamiento →
 *    observación), igual que `ON DELETE SET NULL` en Supabase, y reencola esos registros.
 * 5. Borra la fila local (las FK `ON DELETE CASCADE` eliminan los descendientes) y encola
 *    un único `delete`: en Supabase la cascada borra el resto.
 *
 * El `delete` se encola siempre, aunque el registro nunca se haya confirmado: borrar en el
 * servidor algo que no existe no tiene efecto, y así no se pierde el caso de un envío que
 * llegó al servidor pero cuya confirmación no alcanzó a registrarse.
 */
import { retirarColaDePredio, retirarDeCola } from '@/db/repositories/retiroCola';
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { rutaEvidencia } from '@/services/storagePaths';
import type { ObservacionLocal, TratamientoLocal } from '@/types/local';

export type EntidadBorrable = 'predios' | 'subparcelas' | 'observaciones' | 'tratamientos';

export interface PayloadBorrado {
  /** Objetos del bucket privado que deben eliminarse antes que la fila. */
  storage_paths: string[];
}

export interface ResultadoBorrado {
  /** Archivos cifrados locales a eliminar una vez confirmada la transacción. */
  rutasLocales: string[];
}

/** El registro existe, pero el usuario no puede borrarlo (p. ej. un tratamiento prescrito). */
export class BorradoNoPermitidoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'BorradoNoPermitidoError';
  }
}

export class RegistroNoEncontradoError extends Error {
  constructor(entidad: EntidadBorrable) {
    super(`No se encontró el registro (${entidad}) o no pertenece al usuario.`);
    this.name = 'RegistroNoEncontradoError';
  }
}

interface FotoSubarbol {
  id: string;
  observacion_id: string;
  predio_id: string;
  user_id: string;
  local_path: string | null;
  storage_path: string | null;
}

const SELECT_FOTOS = `
  SELECT f.id, f.observacion_id, o.predio_id, p.user_id, f.local_path, f.storage_path
  FROM fotografias f
  JOIN observaciones o ON o.id = f.observacion_id
  JOIN predios p ON p.id = o.predio_id`;

function rutasDe(fotos: readonly FotoSubarbol[]): { locales: string[]; storage: string[] } {
  const storage = fotos.map(
    (f) => f.storage_path ?? rutaEvidencia(f.user_id, f.predio_id, f.observacion_id, f.id),
  );
  const locales = fotos.flatMap((f) => (f.local_path !== null ? [f.local_path] : []));
  return { locales, storage };
}

async function ids(txn: TxDatabase, sql: string, ...params: string[]): Promise<string[]> {
  const rows = await txn.getAllAsync<{ id: string }>(sql, ...params);
  return rows.map((r) => r.id);
}

async function encolarBorrado(
  txn: TxDatabase,
  entidad: EntidadBorrable,
  id: string,
  storagePaths: readonly string[],
): Promise<void> {
  const payload: PayloadBorrado = { storage_paths: [...storagePaths] };
  await enqueue(txn, entidad, id, 'delete', { ...payload });
}

/**
 * Desvincula y reencola las observaciones de una subparcela (espejo de
 * ON DELETE SET NULL). `columna` es una constante del código, nunca una entrada de usuario.
 */
async function desvincularObservaciones(
  txn: TxDatabase,
  columna: 'subparcela_id',
  padreId: string,
): Promise<void> {
  const afectadas = await ids(txn, `SELECT id FROM observaciones WHERE ${columna} = ?;`, padreId);
  for (const id of afectadas) {
    await txn.runAsync(
      `UPDATE observaciones SET ${columna} = NULL, sync_status = 'pending' WHERE id = ?;`,
      id,
    );
    const fila = await txn.getFirstAsync<ObservacionLocal>('SELECT * FROM observaciones WHERE id = ?;', id);
    if (fila !== null) await enqueue(txn, 'observaciones', id, 'upsert', filaAPayload(fila));
  }
}

/**
 * Desvincula los tratamientos de una observación (espejo de ON DELETE SET NULL).
 * Solo se reencolan los `historico`, que son los únicos que el agricultor puede escribir (RLS
 * `tratamientos_update`). Un tratamiento prescrito, aplicado o anulado se desvincula solo en el
 * teléfono: al sincronizar el borrado de la observación, la FK del servidor hace el mismo SET NULL.
 */
async function desvincularTratamientos(txn: TxDatabase, observacionId: string): Promise<void> {
  const afectados = await txn.getAllAsync<{ id: string; estado: string }>(
    'SELECT id, estado FROM tratamientos WHERE observacion_id = ?;',
    observacionId,
  );
  for (const { id, estado } of afectados) {
    if (estado !== 'historico') {
      await txn.runAsync('UPDATE tratamientos SET observacion_id = NULL WHERE id = ?;', id);
      continue;
    }
    await txn.runAsync(
      "UPDATE tratamientos SET observacion_id = NULL, sync_status = 'pending' WHERE id = ?;",
      id,
    );
    const fila = await txn.getFirstAsync<TratamientoLocal>('SELECT * FROM tratamientos WHERE id = ?;', id);
    if (fila !== null) await enqueue(txn, 'tratamientos', id, 'upsert', filaAPayload(fila));
  }
}

export async function deletePredio(db: TxDatabase, userId: string, id: string): Promise<ResultadoBorrado> {
  return runInTransaction(db, async (txn) => {
    const predio = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM predios WHERE id = ? AND user_id = ?;',
      id,
      userId,
    );
    if (predio === null) throw new RegistroNoEncontradoError('predios');

    const fotos = await txn.getAllAsync<FotoSubarbol>(`${SELECT_FOTOS} WHERE o.predio_id = ?;`, id);
    // Upserts del subárbol, incluidos dictámenes, prescripciones y aplicaciones (Fase 8).
    await retirarColaDePredio(txn, id);

    await txn.runAsync('DELETE FROM predios WHERE id = ?;', id);
    const { locales, storage } = rutasDe(fotos);
    await encolarBorrado(txn, 'predios', id, storage);
    return { rutasLocales: locales };
  });
}

export async function deleteSubparcela(
  db: TxDatabase,
  userId: string,
  id: string,
): Promise<ResultadoBorrado> {
  return runInTransaction(db, async (txn) => {
    const sub = await txn.getFirstAsync<{ id: string }>(
      `SELECT s.id FROM subparcelas s JOIN predios p ON p.id = s.predio_id
       WHERE s.id = ? AND p.user_id = ?;`,
      id,
      userId,
    );
    if (sub === null) throw new RegistroNoEncontradoError('subparcelas');

    await desvincularObservaciones(txn, 'subparcela_id', id);
    await retirarDeCola(txn, 'subparcelas', [id]);
    await txn.runAsync('DELETE FROM subparcelas WHERE id = ?;', id);
    await encolarBorrado(txn, 'subparcelas', id, []);
    return { rutasLocales: [] };
  });
}

export async function deleteObservacion(
  db: TxDatabase,
  userId: string,
  id: string,
): Promise<ResultadoBorrado> {
  return runInTransaction(db, async (txn) => {
    const obs = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM observaciones WHERE id = ? AND user_id = ?;',
      id,
      userId,
    );
    if (obs === null) throw new RegistroNoEncontradoError('observaciones');

    const fotos = await txn.getAllAsync<FotoSubarbol>(`${SELECT_FOTOS} WHERE f.observacion_id = ?;`, id);
    await desvincularTratamientos(txn, id);
    await retirarDeCola(txn, 'fotografias', fotos.map((f) => f.id));
    await retirarDeCola(txn, 'observaciones', [id]);

    await txn.runAsync('DELETE FROM observaciones WHERE id = ?;', id);
    const { locales, storage } = rutasDe(fotos);
    await encolarBorrado(txn, 'observaciones', id, storage);
    return { rutasLocales: locales };
  });
}

export async function deleteTratamiento(
  db: TxDatabase,
  userId: string,
  id: string,
): Promise<ResultadoBorrado> {
  return runInTransaction(db, async (txn) => {
    const t = await txn.getFirstAsync<{ estado: string }>(
      'SELECT estado FROM tratamientos WHERE id = ? AND predio_id IN (SELECT id FROM predios WHERE user_id = ?);',
      id,
      userId,
    );
    if (t === null) throw new RegistroNoEncontradoError('tratamientos');
    // El dueño solo puede borrar los `historico` (RLS `tratamientos_delete`); una prescripción se
    // anula, no se borra.
    if (t.estado !== 'historico') {
      throw new BorradoNoPermitidoError('Solo se eliminan tratamientos históricos; una prescripción no se borra.');
    }
    await txn.runAsync('DELETE FROM tratamientos WHERE id = ?;', id);
    await retirarDeCola(txn, 'tratamientos', [id]);
    await encolarBorrado(txn, 'tratamientos', id, []);
    return { rutasLocales: [] };
  });
}
