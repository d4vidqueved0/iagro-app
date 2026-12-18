/**
 * Subparcelas (Fase 7): polígonos validados con Turf, área precalculada, UUIDv4 de cliente y
 * encolado en la misma transacción. Los solapes se rechazan antes de guardar (también los
 * rechaza Supabase con un trigger).
 */
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import { listPrediccionesDeObservacion, ultimaPorFoto } from '@/db/repositories/predicciones';
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { estadoSubparcela } from '@/services/geo/estadoSubparcela';
import type { SubparcelaMapa } from '@/services/geo/estiloMapa';
import { parsearGeometria, validarPoligono } from '@/services/geo/poligono';
import { buscarSolape, type SubparcelaGeo } from '@/services/geo/solape';
import type { SubparcelaInput } from '@/types/forms';
import type { SubparcelaLocal } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

export class SubparcelaInvalidaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'SubparcelaInvalidaError';
  }
}

export function listSubparcelasDePredio(
  db: ReadDb,
  userId: string,
  predioId: string,
): Promise<SubparcelaLocal[]> {
  return db.getAllAsync<SubparcelaLocal>(
    `SELECT s.* FROM subparcelas s
     WHERE s.predio_id = ? AND ${predioAccesible('s.predio_id')} ORDER BY s.nombre COLLATE NOCASE;`,
    predioId,
    userId,
  );
}

export function getSubparcela(db: ReadDb, userId: string, id: string): Promise<SubparcelaLocal | null> {
  return db.getFirstAsync<SubparcelaLocal>(
    `SELECT s.* FROM subparcelas s WHERE s.id = ? AND ${predioAccesible('s.predio_id')};`,
    id,
    userId,
  );
}

export function aGeo(s: SubparcelaLocal): SubparcelaGeo {
  return { id: s.id, nombre: s.nombre, geometria: parsearGeometria(s.geometria_geojson) };
}

/** Subparcelas del predio con su estado orientativo (última observación vinculada). */
export async function listSubparcelasConEstado(
  db: ReadDb,
  userId: string,
  predioId: string,
): Promise<SubparcelaMapa[]> {
  const subparcelas = await listSubparcelasDePredio(db, userId, predioId);
  const resultado: SubparcelaMapa[] = [];
  for (const s of subparcelas) {
    const obs = await db.getFirstAsync<{ id: string; fecha_observacion: string }>(
      // Fase 8: una observación rechazada por el agrónomo no cuenta para el estado del mapa.
      `SELECT id, fecha_observacion FROM observaciones
       WHERE subparcela_id = ? AND estado_revision <> 'rechazada'
       ORDER BY fecha_observacion DESC LIMIT 1;`,
      s.id,
    );
    const predicciones = obs === null ? [] : [...ultimaPorFoto(await listPrediccionesDeObservacion(db, obs.id)).values()];
    resultado.push({
      id: s.id,
      nombre: s.nombre,
      area_hectareas: s.area_hectareas,
      geometria: parsearGeometria(s.geometria_geojson),
      estado: estadoSubparcela(obs, predicciones),
    });
  }
  return resultado;
}

/** Valida el polígono y los solapes contra las demás subparcelas del predio (en la transacción). */
async function prepararGeometria(
  txn: TxDatabase,
  predioId: string,
  input: SubparcelaInput,
  excluirId: string | null,
): Promise<{ geojson: string; ha: number }> {
  const r = validarPoligono(input.vertices);
  if (!r.ok) throw new SubparcelaInvalidaError(r.mensaje);
  const otras = await txn.getAllAsync<SubparcelaLocal>('SELECT * FROM subparcelas WHERE predio_id = ?;', predioId);
  const solape = buscarSolape(r.poligono.geometry, otras.map(aGeo), excluirId);
  if (solape !== null) {
    throw new SubparcelaInvalidaError(
      `Se superpone con «${solape.nombre}» (${solape.m2} m²). Ajusta los vértices para que solo compartan bordes.`,
    );
  }
  return { geojson: JSON.stringify(r.poligono.geometry), ha: r.area.ha };
}

async function encolar(txn: TxDatabase, id: string): Promise<void> {
  const fila = await txn.getFirstAsync<SubparcelaLocal>('SELECT * FROM subparcelas WHERE id = ?;', id);
  if (fila === null) throw new Error('La subparcela no se guardó.');
  await enqueue(txn, 'subparcelas', id, 'upsert', filaAPayload(fila));
}

export async function createSubparcela(
  db: TxDatabase,
  userId: string,
  predioId: string,
  input: SubparcelaInput,
): Promise<string> {
  const id = randomUUID();
  await runInTransaction(db, async (txn) => {
    const predio = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM predios WHERE id = ? AND user_id = ?;',
      predioId,
      userId,
    );
    if (predio === null) throw new Error('Predio no encontrado.');
    const { geojson, ha } = await prepararGeometria(txn, predioId, input, null);
    await txn.runAsync(
      `INSERT INTO subparcelas (id, predio_id, nombre, variedad_trigo, fecha_siembra, area_hectareas, geometria_geojson)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      id,
      predioId,
      input.nombre,
      input.variedad_trigo,
      input.fecha_siembra,
      ha,
      geojson,
    );
    await encolar(txn, id);
  });
  return id;
}

export async function updateSubparcela(
  db: TxDatabase,
  userId: string,
  id: string,
  input: SubparcelaInput,
): Promise<void> {
  await runInTransaction(db, async (txn) => {
    // Solo el dueño del predio edita (el agrónomo asignado solo lee): no basta `predioAccesible`.
    const actual = await txn.getFirstAsync<SubparcelaLocal>(
      `SELECT s.* FROM subparcelas s JOIN predios p ON p.id = s.predio_id
       WHERE s.id = ? AND p.user_id = ?;`,
      id,
      userId,
    );
    if (actual === null) throw new Error('Subparcela no encontrada.');
    const { geojson, ha } = await prepararGeometria(txn, actual.predio_id, input, id);
    await txn.runAsync(
      `UPDATE subparcelas SET nombre = ?, variedad_trigo = ?, fecha_siembra = ?, area_hectareas = ?,
         geometria_geojson = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), sync_status = 'pending'
       WHERE id = ?;`,
      input.nombre,
      input.variedad_trigo,
      input.fecha_siembra,
      ha,
      geojson,
      id,
    );
    await encolar(txn, id);
  });
}

/** La subparcela (si se indica) debe pertenecer al predio de la observación. */
export async function verificarSubparcelaDelPredio(
  txn: TxDatabase,
  subparcelaId: string | null,
  predioId: string,
): Promise<void> {
  if (subparcelaId === null) return;
  const s = await txn.getFirstAsync<{ id: string }>(
    'SELECT id FROM subparcelas WHERE id = ? AND predio_id = ?;',
    subparcelaId,
    predioId,
  );
  if (s === null) throw new Error('La subparcela no pertenece a este predio.');
}
