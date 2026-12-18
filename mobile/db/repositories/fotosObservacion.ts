/**
 * Fotos de una observación ya creada (QA final): el agricultor puede agregar y quitar fotos
 * mientras la observación no tenga dictamen final (`pendiente_revision` o `requiere_antecedentes`).
 * Tras `aceptada` o `rechazada` las fotos quedan fijas como evidencia (Supabase lo exige también,
 * migración `20261213000001_fotos_hasta_dictamen.sql`).
 *
 * Cada cambio vuelve a encolar la observación con su `estado_revision` local como base: si el
 * agrónomo había pedido antecedentes, la respuesta (aunque sea solo con fotos) la devuelve a
 * `pendiente_revision` en el servidor.
 */
import { retirarDeCola } from '@/db/repositories/retiroCola';
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { rutaEvidencia } from '@/services/storagePaths';
import { MAX_FOTOS_POR_OBSERVACION } from '@/services/validation';
import type { FotoCifrada } from '@/types/forms';
import type { FotografiaLocal, ObservacionLocal } from '@/types/local';

export class FotosBloqueadasError extends Error {
  constructor() {
    super('La observación ya tiene dictamen: sus fotos son evidencia y no se modifican.');
    this.name = 'FotosBloqueadasError';
  }
}

/** Estados en que el agricultor aún puede cambiar las fotos. */
export function fotosEditables(estado: ObservacionLocal['estado_revision']): boolean {
  return estado === 'pendiente_revision' || estado === 'requiere_antecedentes';
}

async function observacionEditable(txn: TxDatabase, userId: string, observacionId: string): Promise<ObservacionLocal> {
  const obs = await txn.getFirstAsync<ObservacionLocal>(
    'SELECT * FROM observaciones WHERE id = ? AND user_id = ?;',
    observacionId,
    userId,
  );
  if (obs === null) throw new Error('Observación no encontrada.');
  if (!fotosEditables(obs.estado_revision)) throw new FotosBloqueadasError();
  return obs;
}

/** Vuelve a encolar la observación (su `estado_revision` viaja como base de la edición). */
async function reencolarObservacion(txn: TxDatabase, observacionId: string): Promise<void> {
  await txn.runAsync("UPDATE observaciones SET sync_status = 'pending' WHERE id = ?;", observacionId);
  const fila = await txn.getFirstAsync<ObservacionLocal>('SELECT * FROM observaciones WHERE id = ?;', observacionId);
  if (fila === null) throw new Error('La observación no se guardó.');
  await enqueue(txn, 'observaciones', observacionId, 'upsert', filaAPayload(fila));
}

/** Agrega fotos ya cifradas en disco a una observación existente y las encola para subir. */
export async function agregarFotosObservacion(
  db: TxDatabase,
  userId: string,
  observacionId: string,
  fotos: readonly FotoCifrada[],
): Promise<void> {
  if (fotos.length === 0) return;
  await runInTransaction(db, async (txn) => {
    const obs = await observacionEditable(txn, userId, observacionId);
    const actuales = await txn.getFirstAsync<{ n: number }>(
      'SELECT count(*) AS n FROM fotografias WHERE observacion_id = ?;',
      observacionId,
    );
    if ((actuales?.n ?? 0) + fotos.length > MAX_FOTOS_POR_OBSERVACION) {
      throw new Error(`Máximo ${MAX_FOTOS_POR_OBSERVACION} fotos por observación.`);
    }
    for (const foto of fotos) {
      await txn.runAsync(
        'INSERT INTO fotografias (id, observacion_id, local_path, sha256_hash) VALUES (?, ?, ?, ?);',
        foto.id,
        observacionId,
        foto.localPath,
        foto.sha256,
      );
      const fila = await txn.getFirstAsync<FotografiaLocal>('SELECT * FROM fotografias WHERE id = ?;', foto.id);
      if (fila === null) throw new Error('La fotografía no se guardó.');
      await enqueue(txn, 'fotografias', foto.id, 'upsert', {
        ...filaAPayload(fila),
        storage_path: rutaEvidencia(userId, obs.predio_id, observacionId, foto.id),
      });
    }
    await reencolarObservacion(txn, observacionId);
  });
}

/**
 * Quita una foto: retira su subida pendiente y encola su borrado remoto (primero el objeto de
 * Storage, luego la fila; `predicciones_ia` cae en cascada).
 * Devuelve la ruta del archivo cifrado local para borrarlo tras confirmar la transacción.
 */
export async function quitarFotoObservacion(db: TxDatabase, userId: string, fotoId: string): Promise<string | null> {
  return runInTransaction(db, async (txn) => {
    const foto = await txn.getFirstAsync<FotografiaLocal>('SELECT * FROM fotografias WHERE id = ?;', fotoId);
    if (foto === null) throw new Error('Foto no encontrada.');
    const obs = await observacionEditable(txn, userId, foto.observacion_id);
    await retirarDeCola(txn, 'fotografias', [fotoId]);
    await txn.runAsync('DELETE FROM predicciones_ia WHERE fotografia_id = ?;', fotoId);
    await txn.runAsync('DELETE FROM fotografias WHERE id = ?;', fotoId);
    // Siempre se encola el borrado remoto: la foto pudo subir (aunque sea a medias, solo a Storage).
    // Si nunca llegó, borrar en Storage y en la tabla es idempotente (0 filas, objeto ausente).
    const ruta = foto.storage_path ?? rutaEvidencia(userId, obs.predio_id, obs.id, fotoId);
    await enqueue(txn, 'fotografias', fotoId, 'delete', { storage_paths: [ruta] });
    await reencolarObservacion(txn, obs.id);
    return foto.local_path;
  });
}
