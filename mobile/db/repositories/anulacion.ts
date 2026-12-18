/**
 * Anulación offline de una prescripción (agrónomo asignado). Se envía con la entidad de cola
 * `anulaciones` a FastAPI `POST /v1/tratamientos/{id}/anulacion`, que llama a la RPC
 * `anular_prescripcion` con el JWT del usuario (doble barrera, CLAUDE.md §5.8).
 */
import { rolEnPredio } from '@/db/repositories/acceso';
import { OperacionRechazadaError } from '@/db/repositories/revision';
import { enqueue } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { MAX_MOTIVO_ANULACION, type PayloadAnulacion } from '@/types/fase8';
import type { TratamientoLocal } from '@/types/local';

/**
 * Anula offline una prescripción aún no aplicada (`prescrito → anulado`), con motivo obligatorio.
 * Solo el agrónomo asignado al predio (como `anular_prescripcion`); el servidor revalida al
 * sincronizar y, si el agricultor ya registró la aplicación, el rechazo queda visible en la cola.
 */
export async function anularPrescripcionLocal(
  db: TxDatabase,
  userId: string,
  tratamientoId: string,
  motivo: string,
  now: Date = new Date(),
): Promise<void> {
  const texto = motivo.trim() === '' ? null : motivo.trim();
  if (texto === null || texto.length > MAX_MOTIVO_ANULACION) {
    throw new OperacionRechazadaError(`El motivo es obligatorio (máximo ${MAX_MOTIVO_ANULACION} caracteres).`);
  }
  await runInTransaction(db, async (txn) => {
    const t = await txn.getFirstAsync<TratamientoLocal>('SELECT * FROM tratamientos WHERE id = ?;', tratamientoId);
    if (t === null || (await rolEnPredio(txn, userId, t.predio_id)) !== 'agronomo') {
      throw new OperacionRechazadaError('Solo el agrónomo asignado al predio puede anular la prescripción.');
    }
    if (t.estado !== 'prescrito') {
      throw new OperacionRechazadaError('Solo se anula una prescripción que aún no se aplica.');
    }
    await txn.runAsync(
      "UPDATE tratamientos SET estado = 'anulado', motivo_anulacion = ?, updated_at = ? WHERE id = ?;",
      texto,
      now.toISOString(),
      tratamientoId,
    );
    const payload: PayloadAnulacion = { tratamiento_id: tratamientoId, motivo: texto };
    await enqueue(txn, 'anulaciones', tratamientoId, 'upsert', { ...payload });
  });
}
