/**
 * Acceso de LECTURA por predio (Fase 8): dueño o profesional asignado, activo y aceptado
 * (vista `predios_accesibles`, migración local 5). Las escrituras del agricultor siguen
 * exigiendo `predios.user_id = ?`.
 *
 * Uso: `WHERE ${predioAccesible('s.predio_id')}` con un solo parámetro: el id del usuario.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

export function predioAccesible(columna: string): string {
  return `EXISTS (SELECT 1 FROM predios_accesibles a WHERE a.predio_id = ${columna} AND a.usuario_id = ?)`;
}

/** El rol en el predio es siempre `agronomo` (el rol `tecnico` se eliminó). */
export type RolAcceso = 'dueno' | 'agronomo';

/** Rol del usuario en el predio según la réplica local; `null` si no tiene acceso. */
export async function rolEnPredio(
  db: Pick<SQLiteDatabase, 'getFirstAsync'>,
  userId: string,
  predioId: string,
): Promise<RolAcceso | null> {
  const row = await db.getFirstAsync<{ rol: RolAcceso }>(
    `SELECT rol FROM predios_accesibles WHERE predio_id = ? AND usuario_id = ?
     ORDER BY CASE rol WHEN 'dueno' THEN 0 ELSE 1 END LIMIT 1;`,
    predioId,
    userId,
  );
  return row?.rol ?? null;
}
