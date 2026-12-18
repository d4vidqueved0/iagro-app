/**
 * Completa `clima_snapshot` de las observaciones georreferenciadas que aún no lo tienen,
 * antes de enviarlas. Nunca bloquea la sincronización: si Open-Meteo falla, la
 * observación se envía sin clima y se completa en una ejecución posterior (otro upsert).
 * Solo toca observaciones de predios del usuario: las de predios asignados son del agricultor.
 */
import { enqueue, filaAPayload } from '@/db/repositories/syncQueue';
import { runInTransaction } from '@/db/transaction';
import { MAX_DIAS_PASADOS } from '@/services/openMeteo';
import type { SyncDeps } from '@/services/sync/types';
import type { ObservacionLocal } from '@/types/local';

export const MAX_CONSULTAS_POR_EJECUCION = 20;

interface Candidata {
  id: string;
  lat: number;
  lng: number;
  fecha_observacion: string;
}

export async function completarClima(
  deps: Pick<SyncDeps, 'db' | 'usuarioId' | 'clima' | 'now'>,
  limite: number = MAX_CONSULTAS_POR_EJECUCION,
): Promise<number> {
  const desde = new Date(deps.now().getTime() - MAX_DIAS_PASADOS * 24 * 3600_000).toISOString();
  const candidatas = await deps.db.getAllAsync<Candidata>(
    `SELECT id, lat, lng, fecha_observacion FROM observaciones
     WHERE clima_snapshot IS NULL AND lat IS NOT NULL AND lng IS NOT NULL
       AND fecha_observacion >= ?
       -- Solo predios propios: un agrónomo asignado no puede escribir observaciones ajenas (RLS).
       AND predio_id IN (SELECT id FROM predios WHERE user_id = ?)
     ORDER BY fecha_observacion DESC LIMIT ?;`,
    desde,
    deps.usuarioId,
    limite,
  );

  let completadas = 0;
  for (const obs of candidatas) {
    const r = await deps.clima(obs.lat, obs.lng, obs.fecha_observacion);
    if (r.kind === 'error' && r.transitorio) break; // Probablemente sin red: no insistir.
    if (r.kind !== 'ok') continue;

    await runInTransaction(deps.db, async (txn) => {
      const u = await txn.runAsync(
        `UPDATE observaciones SET clima_snapshot = ?, sync_status = 'pending'
         WHERE id = ? AND clima_snapshot IS NULL;`,
        JSON.stringify(r.snapshot),
        obs.id,
      );
      if (u.changes !== 1) return;
      const fila = await txn.getFirstAsync<ObservacionLocal>(
        'SELECT * FROM observaciones WHERE id = ?;',
        obs.id,
      );
      if (fila !== null) await enqueue(txn, 'observaciones', obs.id, 'upsert', filaAPayload(fila));
    });
    completadas += 1;
  }
  return completadas;
}
