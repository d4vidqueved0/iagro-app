import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import { verificarSubparcelaDelPredio } from '@/db/repositories/subparcelas';
import { verificarTratamientoSeguible } from '@/db/repositories/seguimiento';
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { rutaEvidencia } from '@/services/storagePaths';
import type { ObservacionEdicion, ObservacionInput } from '@/types/forms';
import type { FotografiaLocal, ObservacionLocal } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

export function getObservacion(
  db: ReadDb,
  userId: string,
  id: string,
): Promise<ObservacionLocal | null> {
  return db.getFirstAsync<ObservacionLocal>(
    `SELECT o.* FROM observaciones o WHERE o.id = ? AND ${predioAccesible('o.predio_id')};`,
    id,
    userId,
  );
}

export function listFotografiasDeObservacion(
  db: ReadDb,
  observacionId: string,
): Promise<FotografiaLocal[]> {
  return db.getAllAsync<FotografiaLocal>(
    'SELECT * FROM fotografias WHERE observacion_id = ? ORDER BY created_at;',
    observacionId,
  );
}

/** Rutas locales de todas las fotos registradas (para limpiar archivos huérfanos). */
export async function listRutasLocalesDeFotos(db: ReadDb): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ local_path: string }>(
    'SELECT local_path FROM fotografias WHERE local_path IS NOT NULL;',
  );
  return new Set(rows.map((r) => r.local_path));
}

/**
 * Edita solo los datos descriptivos (notas y subparcela). Coordenadas, fecha y fotos son la evidencia
 * de campo y no se modifican. Si se corrige la subparcela, la copia de la variedad pasa a ser la de la
 * nueva subparcela; al quitarla se conserva la copia. Marca la observación pendiente y reemplaza su
 * entrada en la cola.
 */
export async function updateObservacion(
  db: TxDatabase,
  userId: string,
  id: string,
  input: ObservacionEdicion,
): Promise<void> {
  await runInTransaction(db, async (txn) => {
    const actual = await getObservacion(txn, userId, id);
    if (actual === null) throw new Error('Observación no encontrada.');
    await verificarSubparcelaDelPredio(txn, input.subparcela_id, actual.predio_id);
    // Bloque 3: la evolución solo se corrige en un control; una detección inicial no la lleva.
    const evolucion =
      actual.tipo_registro === 'seguimiento_tratamiento'
        ? (input.evolucion_observada ?? actual.evolucion_observada)
        : null;
    const variedad =
      input.subparcela_id !== null && input.subparcela_id !== actual.subparcela_id
        ? await variedadDeSubparcela(txn, input.subparcela_id)
        : actual.variedad_trigo_snap;
    const r = await txn.runAsync(
      `UPDATE observaciones SET subparcela_id = ?, variedad_trigo_snap = ?, notas = ?, evolucion_observada = ?,
         sync_status = 'pending'
       WHERE id = ? AND user_id = ?;`,
      input.subparcela_id,
      variedad ?? actual.variedad_trigo_snap,
      input.notas,
      evolucion,
      id,
      userId,
    );
    if (r.changes !== 1) throw new Error('Observación no encontrada.');
    const fila = await txn.getFirstAsync<ObservacionLocal>('SELECT * FROM observaciones WHERE id = ?;', id);
    if (fila === null) throw new Error('La observación no se guardó.');
    await enqueue(txn, 'observaciones', id, 'upsert', filaAPayload(fila));
  });
}

/**
 * Crea la observación y sus fotografías (ya cifradas en disco) en una sola transacción,
 * encolando cada registro. Orden de cola: observación antes que sus fotos.
 */
export async function createObservacion(
  db: TxDatabase,
  userId: string,
  predioId: string,
  input: ObservacionInput,
): Promise<string> {
  const id = randomUUID();
  await runInTransaction(db, async (txn) => {
    const predio = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM predios WHERE id = ? AND user_id = ?;',
      predioId,
      userId,
    );
    if (predio === null) throw new Error('Predio no encontrado.');
    await verificarSubparcelaDelPredio(txn, input.subparcela_id, predioId);
    const seguimiento = input.seguimiento ?? null;
    if (seguimiento !== null) await verificarTratamientoSeguible(txn, seguimiento.tratamiento_id, predioId);
    // Espejo de `derivar_variedad_observacion` (Supabase): sin copia, la variedad de la subparcela.
    const variedad =
      textoNoVacio(input.variedad_trigo_snap) ??
      (input.subparcela_id !== null ? await variedadDeSubparcela(txn, input.subparcela_id) : null);
    if (variedad === null) throw new Error('Falta la variedad de trigo de la observación.');

    await txn.runAsync(
      `INSERT INTO observaciones
         (id, predio_id, subparcela_id, variedad_trigo_snap, user_id, lat, lng, precision_gps_m, notas,
          tipo_registro, tratamiento_id, evolucion_observada)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      id,
      predioId,
      input.subparcela_id,
      variedad,
      userId,
      input.ubicacion?.lat ?? null,
      input.ubicacion?.lng ?? null,
      input.ubicacion?.precision_m ?? null,
      input.notas,
      seguimiento !== null ? 'seguimiento_tratamiento' : 'deteccion_inicial',
      seguimiento?.tratamiento_id ?? null,
      seguimiento?.evolucion ?? null,
    );
    const obs = await txn.getFirstAsync<ObservacionLocal>(
      'SELECT * FROM observaciones WHERE id = ?;',
      id,
    );
    if (obs === null) throw new Error('La observación no se guardó.');
    await enqueue(txn, 'observaciones', id, 'upsert', filaAPayload(obs));

    for (const foto of input.fotos) {
      // `storage_path` local queda NULL hasta confirmar la subida (Fase 3); el payload
      // lleva la ruta destino que exige la tabla remota.
      await txn.runAsync(
        'INSERT INTO fotografias (id, observacion_id, local_path, sha256_hash) VALUES (?, ?, ?, ?);',
        foto.id,
        id,
        foto.localPath,
        foto.sha256,
      );
      const fila = await txn.getFirstAsync<FotografiaLocal>(
        'SELECT * FROM fotografias WHERE id = ?;',
        foto.id,
      );
      if (fila === null) throw new Error('La fotografía no se guardó.');
      await enqueue(txn, 'fotografias', foto.id, 'upsert', {
        ...filaAPayload(fila),
        storage_path: rutaEvidencia(userId, predioId, id, foto.id),
      });
    }
  });
  return id;
}

function textoNoVacio(valor: string | null): string | null {
  const t = valor?.trim() ?? '';
  return t === '' ? null : t;
}

async function variedadDeSubparcela(txn: TxDatabase, subparcelaId: string): Promise<string | null> {
  const fila = await txn.getFirstAsync<{ variedad_trigo: string }>(
    'SELECT variedad_trigo FROM subparcelas WHERE id = ?;',
    subparcelaId,
  );
  return fila?.variedad_trigo ?? null;
}
