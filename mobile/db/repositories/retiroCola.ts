/**
 * Retiro de entradas de `sync_queue` que ya no tienen sentido porque su registro local se borra
 * (borrado offline, `borrado.ts`) o se purga (pérdida de acceso al predio, `services/sync/descarga.ts`).
 * Solo se retiran los `upsert`: los `delete` encolados deben llegar al servidor.
 */
import type { TxDatabase } from '@/db/transaction';
import type { EntidadCola } from '@/types/local';

export async function retirarDeCola(
  txn: TxDatabase,
  entidad: EntidadCola,
  ids: readonly string[],
): Promise<void> {
  for (const id of ids) {
    await txn.runAsync(
      "DELETE FROM sync_queue WHERE entidad = ? AND entidad_id = ? AND operacion = 'upsert';",
      entidad,
      id,
    );
  }
}

async function idsDe(txn: TxDatabase, sql: string, predioId: string): Promise<string[]> {
  return (await txn.getAllAsync<{ id: string }>(sql, predioId)).map((r) => r.id);
}

/**
 * Retira los upserts pendientes de un predio y de todo su subárbol, incluidas las operaciones de
 * la Fase 8: dictámenes (`entidad_id` = observación) y prescripciones y aplicaciones (`entidad_id` =
 * tratamiento). Sin su registro local el servidor las rechazaría (o ya no hay a qué aplicarlas).
 * Debe llamarse dentro de la transacción y ANTES de borrar el predio.
 */
export async function retirarColaDePredio(txn: TxDatabase, predioId: string): Promise<void> {
  const observaciones = await idsDe(txn, 'SELECT id FROM observaciones WHERE predio_id = ?;', predioId);
  const tratamientos = await idsDe(txn, 'SELECT id FROM tratamientos WHERE predio_id = ?;', predioId);
  const fotografias = await idsDe(
    txn,
    'SELECT f.id FROM fotografias f JOIN observaciones o ON o.id = f.observacion_id WHERE o.predio_id = ?;',
    predioId,
  );
  const alertas = await idsDe(txn, 'SELECT id FROM alertas_roya WHERE predio_id = ?;', predioId);
  await retirarDeCola(txn, 'anulaciones_alerta', alertas);
  await retirarDeCola(txn, 'alertas_roya', alertas);
  await retirarDeCola(txn, 'dictamenes', observaciones);
  await retirarDeCola(txn, 'prescripciones', tratamientos);
  await retirarDeCola(txn, 'anulaciones', tratamientos);
  await retirarDeCola(txn, 'aplicaciones', tratamientos);
  await retirarDeCola(txn, 'fotografias', fotografias);
  await retirarDeCola(txn, 'tratamientos', tratamientos);
  await retirarDeCola(txn, 'observaciones', observaciones);
  await retirarDeCola(txn, 'subparcelas', await idsDe(txn, 'SELECT id FROM subparcelas WHERE predio_id = ?;', predioId));
  await retirarDeCola(txn, 'predios', [predioId]);
}
