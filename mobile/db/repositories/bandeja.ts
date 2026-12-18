/** Lecturas de la revisión profesional (Fase 8): bandeja del agrónomo y estado del dictamen. */
import type { TxDatabase } from '@/db/transaction';
import type { PerfilLocal, PredioProfesionalLocal } from '@/types/fase8';
import type { ObservacionLocal } from '@/types/local';

type ReadDb = Pick<TxDatabase, 'getFirstAsync' | 'getAllAsync'>;

/** `true` si el dictamen de la observación sigue en la cola (aún sin confirmar). */
export async function dictamenPendiente(db: ReadDb, observacionId: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT count(*) AS n FROM sync_queue WHERE entidad = 'dictamenes' AND entidad_id = ?;",
    observacionId,
  );
  return (row?.n ?? 0) > 0;
}

/** Nombre visible de un profesional del predio (réplica de `predio_profesionales`). */
export async function nombreProfesional(
  db: ReadDb,
  predioId: string,
  usuarioId: string | null,
): Promise<string | null> {
  if (usuarioId === null) return null;
  const row = await db.getFirstAsync<{ nombre_visible: string | null }>(
    'SELECT nombre_visible FROM predio_profesionales WHERE predio_id = ? AND usuario_id = ?;',
    predioId,
    usuarioId,
  );
  return row?.nombre_visible ?? null;
}

export interface ObservacionEnRevision extends ObservacionLocal {
  predio_nombre: string;
  /** P2: subparcela (si la hay) y clase de la última predicción de la IA (preliminar). */
  subparcela_nombre: string | null;
  subparcela_area_hectareas: number | null;
  clase_ia: string | null;
}

/** Bandeja del agrónomo: observaciones por revisar en los predios donde es agrónomo asignado. */
export function listBandejaRevision(db: ReadDb, userId: string): Promise<ObservacionEnRevision[]> {
  return db.getAllAsync<ObservacionEnRevision>(
    `SELECT o.*, p.nombre AS predio_nombre,
       sp.nombre AS subparcela_nombre, sp.area_hectareas AS subparcela_area_hectareas,
       (SELECT pr.clase_predicha FROM predicciones_ia pr
        JOIN fotografias f ON f.id = pr.fotografia_id
        WHERE f.observacion_id = o.id
        ORDER BY pr.created_at DESC LIMIT 1) AS clase_ia
     FROM observaciones o
     JOIN predios p ON p.id = o.predio_id
     LEFT JOIN subparcelas sp ON sp.id = o.subparcela_id
     JOIN predios_accesibles a ON a.predio_id = o.predio_id AND a.usuario_id = ? AND a.rol = 'agronomo'
     WHERE o.estado_revision IN ('pendiente_revision', 'requiere_antecedentes')
     ORDER BY CASE o.estado_revision WHEN 'pendiente_revision' THEN 0 ELSE 1 END, o.fecha_observacion;`,
    userId,
  );
}

export function listProfesionalesDePredio(db: ReadDb, predioId: string): Promise<PredioProfesionalLocal[]> {
  return db.getAllAsync<PredioProfesionalLocal>(
    `SELECT * FROM predio_profesionales WHERE predio_id = ?
     ORDER BY activo DESC, aceptado_at IS NULL, invitado_at DESC;`,
    predioId,
  );
}

export function getPerfil(db: ReadDb, userId: string): Promise<PerfilLocal | null> {
  return db.getFirstAsync<PerfilLocal>('SELECT * FROM perfiles WHERE usuario_id = ?;', userId);
}
