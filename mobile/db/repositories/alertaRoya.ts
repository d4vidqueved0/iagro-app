/**
 * Alerta de roya amarilla a predios cercanos (réplica local). El agrónomo asignado la emite
 * offline sobre una observación con dictamen `aceptada`; viaja en la cola (`alertas_roya` →
 * FastAPI → RPC `emitir_alerta_roya`, doble barrera) y la descarga trae `predios_avisados` y
 * `expira_at`. Las alertas recibidas solo llegan por la descarga (sin datos de origen) y se
 * notifican localmente una sola vez.
 */
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible, rolEnPredio } from '@/db/repositories/acceso';
import { OperacionRechazadaError } from '@/db/repositories/revision';
import { retirarDeCola } from '@/db/repositories/retiroCola';
import { enqueue } from '@/db/repositories/syncQueue';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import {
  esRadioAlerta,
  type AlertaRoyaEmitidaLocal,
  type AlertaRoyaRecibidaVista,
  type PayloadAlertaRoya,
  type PayloadAnulacionAlerta,
  type RadioAlertaKm,
} from '@/types/alertaRoya';

type Lector = Pick<SQLiteDatabase, 'getFirstAsync' | 'getAllAsync'>;

/** Alerta vigente (no anulada ni vencida) de la observación, o `null`. */
export async function alertaDeObservacion(
  db: Lector,
  observacionId: string,
  now: Date = new Date(),
): Promise<AlertaRoyaEmitidaLocal | null> {
  return db.getFirstAsync<AlertaRoyaEmitidaLocal>(
    `SELECT * FROM alertas_roya
     WHERE observacion_id = ? AND anulada_at IS NULL AND (expira_at IS NULL OR expira_at > ?)
     ORDER BY created_at DESC LIMIT 1;`,
    observacionId,
    now.toISOString(),
  );
}

/**
 * Emite offline la alerta. Valida lo mismo que la RPC con los datos locales (agrónomo asignado,
 * dictamen `aceptada`, radio permitido, una alerta activa por observación, ubicación de origen);
 * el servidor revalida al sincronizar. Devuelve el id de cliente.
 */
export async function emitirAlertaLocal(
  db: TxDatabase,
  userId: string,
  observacionId: string,
  radioKm: RadioAlertaKm,
  now: Date = new Date(),
): Promise<string> {
  if (!esRadioAlerta(radioKm)) throw new OperacionRechazadaError('Elija un radio permitido.');
  const id = randomUUID();
  await runInTransaction(db, async (txn) => {
    const obs = await txn.getFirstAsync<{ predio_id: string; estado_revision: string; con_ubicacion: number }>(
      `SELECT o.predio_id, o.estado_revision,
         (o.lat IS NOT NULL OR p.lat IS NOT NULL) AS con_ubicacion
       FROM observaciones o JOIN predios p ON p.id = o.predio_id WHERE o.id = ?;`,
      observacionId,
    );
    if (obs === null || (await rolEnPredio(txn, userId, obs.predio_id)) !== 'agronomo') {
      throw new OperacionRechazadaError('Solo un agrónomo asignado al predio puede emitir la alerta.');
    }
    if (obs.estado_revision !== 'aceptada') {
      throw new OperacionRechazadaError('Primero acepte la observación con su dictamen.');
    }
    if (obs.con_ubicacion !== 1) {
      throw new OperacionRechazadaError('La observación y el predio no tienen ubicación para medir la distancia.');
    }
    if ((await alertaDeObservacion(txn, observacionId, now)) !== null) {
      throw new OperacionRechazadaError('Esta observación ya tiene una alerta activa.');
    }
    const ahora = now.toISOString();
    await txn.runAsync(
      `INSERT INTO alertas_roya (id, observacion_id, predio_id, emisor_id, radio_km, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      id,
      observacionId,
      obs.predio_id,
      userId,
      radioKm,
      ahora,
      ahora,
    );
    const payload: PayloadAlertaRoya = { id, observacion_id: observacionId, radio_km: radioKm };
    await enqueue(txn, 'alertas_roya', id, 'upsert', { ...payload });
  });
  return id;
}

/**
 * Anula la alerta (solo el emisor). Si aún no se envió, basta con retirarla de la cola y borrarla;
 * si ya se envió, queda marcada y viaja `anulaciones_alerta` (la descarga la borra después).
 */
export async function anularAlertaLocal(
  db: TxDatabase,
  userId: string,
  alertaId: string,
  now: Date = new Date(),
): Promise<void> {
  await runInTransaction(db, async (txn) => {
    const a = await txn.getFirstAsync<AlertaRoyaEmitidaLocal>('SELECT * FROM alertas_roya WHERE id = ?;', alertaId);
    if (a === null || a.emisor_id !== userId || (await rolEnPredio(txn, userId, a.predio_id)) !== 'agronomo') {
      throw new OperacionRechazadaError('Solo el agrónomo que emitió la alerta puede anularla.');
    }
    if (a.anulada_at !== null) return;
    const enCola = await txn.getFirstAsync<{ estado: string }>(
      "SELECT estado FROM sync_queue WHERE entidad = 'alertas_roya' AND entidad_id = ?;",
      alertaId,
    );
    if (enCola !== null && enCola.estado !== 'en_proceso') {
      await retirarDeCola(txn, 'alertas_roya', [alertaId]);
      await txn.runAsync('DELETE FROM alertas_roya WHERE id = ?;', alertaId);
      return;
    }
    const ahora = now.toISOString();
    await txn.runAsync(
      "UPDATE alertas_roya SET anulada_at = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?;",
      ahora,
      ahora,
      alertaId,
    );
    const payload: PayloadAnulacionAlerta = { alerta_id: alertaId };
    await enqueue(txn, 'anulaciones_alerta', alertaId, 'upsert', { ...payload });
  });
}

/** Alertas recibidas vigentes en los predios accesibles del usuario, más recientes primero. */
export async function alertasRecibidasVigentes(
  db: Lector,
  userId: string,
  now: Date = new Date(),
): Promise<AlertaRoyaRecibidaVista[]> {
  return db.getAllAsync<AlertaRoyaRecibidaVista>(
    `SELECT r.*, p.nombre AS predio_nombre, p.user_id AS predio_user_id
     FROM alertas_roya_recibidas r JOIN predios p ON p.id = r.predio_id
     WHERE r.expira_at > ? AND ${predioAccesible('r.predio_id')}
     ORDER BY r.fecha_deteccion DESC, r.distancia_km_aprox ASC;`,
    now.toISOString(),
    userId,
  );
}

/** Recibidas vigentes que aún no se notificaron. */
export async function pendientesDeNotificar(
  db: Lector,
  userId: string,
  now: Date = new Date(),
): Promise<AlertaRoyaRecibidaVista[]> {
  return (await alertasRecibidasVigentes(db, userId, now)).filter((a) => a.notificada_at === null);
}

export async function marcarNotificadas(
  db: Pick<SQLiteDatabase, 'runAsync'>,
  ids: readonly string[],
  now: Date = new Date(),
): Promise<void> {
  for (const id of ids) {
    await db.runAsync(
      'UPDATE alertas_roya_recibidas SET notificada_at = ? WHERE id = ? AND notificada_at IS NULL;',
      now.toISOString(),
      id,
    );
  }
}
