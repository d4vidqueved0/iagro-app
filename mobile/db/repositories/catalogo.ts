/**
 * Réplica local de solo lectura del catálogo SAG (Fase 8, SPEC §2.10). No pasa por la cola:
 * se carga desde la semilla verificada (`db/seed/catalogoSag.json`, generada por
 * scripts/sag/generar-semilla.mjs) y la descarga la reemplaza completa si cambió en el servidor.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { runInTransaction, type TxDatabase } from '@/db/transaction';
import semilla from '@/db/seed/catalogoSag.json';
import type { PlaguicidaSag, PlaguicidaSagLocal } from '@/types/fase8';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

export function aPlaguicida(fila: PlaguicidaSagLocal): PlaguicidaSag {
  return {
    ...fila,
    cultivo_autorizado: JSON.parse(fila.cultivo_autorizado) as string[],
    plaga_objetivo: JSON.parse(fila.plaga_objetivo) as string[],
  };
}

async function insertar(txn: TxDatabase, p: PlaguicidaSag, updatedAt: string | null): Promise<void> {
  await txn.runAsync(
    `INSERT INTO catalogo_plaguicidas_sag (
       id, numero_registro_sag, nombre_comercial, ingrediente_activo, cultivo_autorizado,
       plaga_objetivo, dosis_etiqueta, periodo_carencia_dias, tiempo_reingreso_horas,
       estado_vigencia, fecha_actualizacion_fuente, url_etiqueta_oficial, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       numero_registro_sag = excluded.numero_registro_sag, nombre_comercial = excluded.nombre_comercial,
       ingrediente_activo = excluded.ingrediente_activo, cultivo_autorizado = excluded.cultivo_autorizado,
       plaga_objetivo = excluded.plaga_objetivo, dosis_etiqueta = excluded.dosis_etiqueta,
       periodo_carencia_dias = excluded.periodo_carencia_dias,
       tiempo_reingreso_horas = excluded.tiempo_reingreso_horas, estado_vigencia = excluded.estado_vigencia,
       fecha_actualizacion_fuente = excluded.fecha_actualizacion_fuente,
       url_etiqueta_oficial = excluded.url_etiqueta_oficial, updated_at = excluded.updated_at,
       descargado_at = excluded.descargado_at;`,
    p.id,
    p.numero_registro_sag,
    p.nombre_comercial,
    p.ingrediente_activo,
    JSON.stringify(p.cultivo_autorizado),
    JSON.stringify(p.plaga_objetivo),
    p.dosis_etiqueta,
    p.periodo_carencia_dias,
    p.tiempo_reingreso_horas,
    p.estado_vigencia,
    p.fecha_actualizacion_fuente,
    p.url_etiqueta_oficial,
    updatedAt,
  );
}

/** Carga la semilla solo si la réplica está vacía (primera apertura o tras migrar). */
export async function cargarSemillaCatalogo(
  db: TxDatabase,
  productos: readonly PlaguicidaSag[] = semilla.productos as PlaguicidaSag[],
): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM catalogo_plaguicidas_sag;');
  if ((row?.n ?? 0) > 0 || productos.length === 0) return 0;
  await runInTransaction(db, async (txn) => {
    for (const p of productos) await insertar(txn, p, null);
  });
  return productos.length;
}

/**
 * Reemplaza la réplica con la versión descargada (en una transacción): actualiza o agrega cada
 * producto y borra los que ya no vienen, salvo los que referencia algún tratamiento local (FK
 * `tratamientos.plaguicida_sag_id`, migración 10: la copia fija de la prescripción los necesita).
 */
export async function reemplazarCatalogo(
  db: TxDatabase,
  filas: readonly (PlaguicidaSag & { updated_at: string })[],
): Promise<void> {
  await runInTransaction(db, async (txn) => {
    await txn.runAsync(
      `DELETE FROM catalogo_plaguicidas_sag
       WHERE id NOT IN (SELECT value FROM json_each(?))
         AND id NOT IN (SELECT plaguicida_sag_id FROM tratamientos WHERE plaguicida_sag_id IS NOT NULL);`,
      JSON.stringify(filas.map((p) => p.id)),
    );
    for (const p of filas) await insertar(txn, p, p.updated_at);
  });
}

/** `max(updated_at)` de la última descarga; `null` si solo está la semilla. */
export async function versionCatalogo(db: ReadDb): Promise<string | null> {
  const row = await db.getFirstAsync<{ v: string | null }>(
    'SELECT max(updated_at) AS v FROM catalogo_plaguicidas_sag;',
  );
  return row?.v ?? null;
}

/** Productos seleccionables para prescribir: vigentes y autorizados para trigo. */
export async function listPrescribibles(db: ReadDb): Promise<PlaguicidaSag[]> {
  const filas = await db.getAllAsync<PlaguicidaSagLocal>(
    `SELECT c.* FROM catalogo_plaguicidas_sag c
     WHERE c.estado_vigencia = 'vigente'
       AND EXISTS (SELECT 1 FROM json_each(c.cultivo_autorizado) j WHERE j.value = 'trigo')
     ORDER BY c.nombre_comercial COLLATE NOCASE;`,
  );
  return filas.map(aPlaguicida);
}

export async function getPlaguicida(db: ReadDb, id: string): Promise<PlaguicidaSag | null> {
  const fila = await db.getFirstAsync<PlaguicidaSagLocal>(
    'SELECT * FROM catalogo_plaguicidas_sag WHERE id = ?;',
    id,
  );
  return fila === null ? null : aPlaguicida(fila);
}
