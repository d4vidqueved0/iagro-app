import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction, type TxDatabase } from '@/db/transaction';
import type { PredictResponse } from '@/types/inferencia';
import type { PrediccionIaLocal } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync'>;

/**
 * Guarda la predicción devuelta por el servidor como copia ya sincronizada. Idempotente:
 * reemplaza la fila de la misma fotografía y checkpoint (o del mismo id).
 */
export async function guardarPrediccionServidor(db: TxDatabase, r: PredictResponse): Promise<void> {
  const distribucion = Object.fromEntries(r.distribucion.map((d) => [d.clase, d.probabilidad]));
  await runInTransaction(db, async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO predicciones_ia
         (id, fotografia_id, clase_predicha, confianza, distribucion_clases,
          modelo_arquitectura, checkpoint_version, created_at, sync_status, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));`,
      r.prediccion_id,
      r.fotografia_id,
      r.clase_predicha,
      r.confianza,
      JSON.stringify(distribucion),
      r.modelo_arquitectura,
      r.checkpoint_version,
      r.created_at,
    );
  });
}

/** Predicciones de las fotos de la observación, la más reciente primero por foto. */
export function listPrediccionesDeObservacion(
  db: ReadDb,
  observacionId: string,
): Promise<PrediccionIaLocal[]> {
  return db.getAllAsync<PrediccionIaLocal>(
    `SELECT p.* FROM predicciones_ia p
     JOIN fotografias f ON f.id = p.fotografia_id
     WHERE f.observacion_id = ?
     ORDER BY p.fotografia_id, p.created_at DESC;`,
    observacionId,
  );
}

/** Última predicción de cada foto (por fecha del servidor). */
export function ultimaPorFoto(predicciones: readonly PrediccionIaLocal[]): Map<string, PrediccionIaLocal> {
  const mapa = new Map<string, PrediccionIaLocal>();
  for (const p of predicciones) {
    const actual = mapa.get(p.fotografia_id);
    if (actual === undefined || p.created_at > actual.created_at) mapa.set(p.fotografia_id, p);
  }
  return mapa;
}

/** Distribución guardada como JSON → lista en el orden indicado (faltantes = 0). */
export function distribucionOrdenada(
  raw: string,
  orden: readonly string[],
): { clase: string; probabilidad: number }[] {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    obj = null;
  }
  const valores = typeof obj === 'object' && obj !== null ? (obj as Record<string, unknown>) : {};
  return orden.map((clase) => {
    const v = valores[clase];
    return { clase, probabilidad: typeof v === 'number' && Number.isFinite(v) ? v : 0 };
  });
}
