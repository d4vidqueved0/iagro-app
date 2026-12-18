import { centroid } from '@turf/centroid';
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { validarPoligono } from '@/services/geo/poligono';
import type { PosicionGeo, PredioInput } from '@/types/forms';
import type { ObservacionLocal, PredioLocal } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

export function listPredios(db: ReadDb, userId: string): Promise<PredioLocal[]> {
  return db.getAllAsync<PredioLocal>(
    `SELECT p.* FROM predios p WHERE ${predioAccesible('p.id')} ORDER BY p.nombre COLLATE NOCASE;`,
    userId,
  );
}

export function getPredio(db: ReadDb, userId: string, id: string): Promise<PredioLocal | null> {
  return db.getFirstAsync<PredioLocal>(
    `SELECT p.* FROM predios p WHERE p.id = ? AND ${predioAccesible('p.id')};`,
    id,
    userId,
  );
}

export function listObservacionesDePredio(db: ReadDb, predioId: string): Promise<ObservacionLocal[]> {
  return db.getAllAsync<ObservacionLocal>(
    'SELECT * FROM observaciones WHERE predio_id = ? ORDER BY fecha_observacion DESC;',
    predioId,
  );
}

async function encolarPredio(txn: TxDatabase, id: string): Promise<void> {
  const fila = await txn.getFirstAsync<PredioLocal>('SELECT * FROM predios WHERE id = ?;', id);
  if (fila === null) throw new Error('El predio no se guardó.');
  await enqueue(txn, 'predios', id, 'upsert', filaAPayload(fila));
}

export class LimiteInvalidoError extends Error {
  constructor(detalle: string) {
    super(`El límite del predio no es válido: ${detalle}`);
    this.name = 'LimiteInvalidoError';
  }
}

/** Límite obligatorio → GeoJSON y centroide (la ubicación del predio). Lanza si no es válido. */
function columnasLimite(limite: readonly PosicionGeo[]): { geojson: string; lat: number; lng: number } {
  const v = validarPoligono(limite);
  if (!v.ok) throw new LimiteInvalidoError(v.mensaje);
  const [lng, lat] = centroid(v.poligono).geometry.coordinates;
  if (lng === undefined || lat === undefined) throw new LimiteInvalidoError('sin centro');
  return { geojson: JSON.stringify(v.poligono.geometry), lat, lng };
}

/**
 * Crea el predio con su límite (obligatorio), UUIDv4 de cliente y lo encola en la misma
 * transacción. La ubicación (`lat`/`lng`) es el centroide del límite.
 */
export async function createPredio(
  db: TxDatabase,
  userId: string,
  input: PredioInput,
  limite: readonly PosicionGeo[],
): Promise<string> {
  const id = randomUUID();
  const l = columnasLimite(limite);
  await runInTransaction(db, async (txn) => {
    await txn.runAsync(
      'INSERT INTO predios (id, user_id, nombre, superficie_ha, lat, lng, limite_geojson) VALUES (?, ?, ?, ?, ?, ?, ?);',
      id,
      userId,
      input.nombre,
      input.superficie_ha,
      l.lat,
      l.lng,
      l.geojson,
    );
    await encolarPredio(txn, id);
  });
  return id;
}

/** Actualiza nombre y superficie declarada (solo el dueño), lo marca pendiente y lo reencola. */
export async function updatePredio(
  db: TxDatabase,
  userId: string,
  id: string,
  input: PredioInput,
): Promise<void> {
  await runInTransaction(db, async (txn) => {
    const result = await txn.runAsync(
      `UPDATE predios SET nombre = ?, superficie_ha = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), sync_status = 'pending'
       WHERE id = ? AND user_id = ?;`,
      input.nombre,
      input.superficie_ha,
      id,
      userId,
    );
    if (result.changes !== 1) throw new Error('Predio no encontrado.');
    await encolarPredio(txn, id);
  });
}

/**
 * Cambia el límite (solo el dueño). Quien llama valida antes que las subparcelas sigan dentro
 * (`subparcelaFueraDelLimite`); Supabase lo vuelve a validar al sincronizar.
 */
export async function updateLimitePredio(
  db: TxDatabase,
  userId: string,
  id: string,
  limite: readonly PosicionGeo[],
): Promise<void> {
  const l = columnasLimite(limite);
  await runInTransaction(db, async (txn) => {
    const result = await txn.runAsync(
      `UPDATE predios SET limite_geojson = ?, lat = ?, lng = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), sync_status = 'pending'
       WHERE id = ? AND user_id = ?;`,
      l.geojson,
      l.lat,
      l.lng,
      id,
      userId,
    );
    if (result.changes !== 1) throw new Error('Predio no encontrado.');
    await encolarPredio(txn, id);
  });
}
