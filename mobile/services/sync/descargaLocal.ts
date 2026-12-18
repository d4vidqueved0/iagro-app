/**
 * Aplicación local de las filas descargadas (Fase 8). Genérica por columnas: de cada fila remota
 * se toman solo las columnas que existen en la tabla SQLite (PRAGMA table_info); las columnas
 * solo locales (`sync_status`, `synced_at`, `local_path`, `descargado_at`) nunca vienen del
 * servidor. JSON → texto y booleanos → 0/1.
 *
 * `tabla` siempre proviene de la lista fija TABLAS_DESCARGA (nunca de entrada del usuario).
 */
import type { TxDatabase } from '@/db/transaction';

const SOLO_LOCALES = new Set(['sync_status', 'synced_at', 'local_path', 'descargado_at']);
const cacheColumnas = new Map<string, Set<string>>();

export async function columnasDe(db: TxDatabase, tabla: string): Promise<Set<string>> {
  const cache = cacheColumnas.get(tabla);
  if (cache !== undefined) return cache;
  const filas = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${tabla});`);
  const cols = new Set(filas.map((f) => f.name));
  cacheColumnas.set(tabla, cols);
  return cols;
}

function valorSqlite(v: unknown): string | number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number' || typeof v === 'string') return v;
  return JSON.stringify(v);
}

/** UPSERT local de una fila remota, marcada como sincronizada (conserva `local_path`). */
export async function aplicarFila(
  db: TxDatabase,
  tabla: string,
  columnas: Set<string>,
  fila: Record<string, unknown>,
  ahora: string,
): Promise<void> {
  const remotas = Object.keys(fila).filter((c) => columnas.has(c) && !SOLO_LOCALES.has(c));
  const valores: (string | number | null)[] = remotas.map((c) => valorSqlite(fila[c]));
  const extra: [string, string][] = [];
  if (columnas.has('sync_status')) extra.push(['sync_status', 'synced'], ['synced_at', ahora]);
  if (columnas.has('descargado_at')) extra.push(['descargado_at', ahora]);
  const cols = [...remotas, ...extra.map(([c]) => c)];
  const actualizar = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
  await db.runAsync(
    `INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
     ON CONFLICT (id) DO UPDATE SET ${actualizar.join(', ')};`,
    ...valores,
    ...extra.map(([, v]) => v),
  );
}

/**
 * `true` si la descarga puede escribir o borrar la fila local: no existe o está sincronizada, y
 * no tiene entradas en la cola (incluidos dictámenes, prescripciones y aplicaciones, cuya
 * `entidad_id` es la observación o el tratamiento).
 */
export async function puedeSobrescribir(db: TxDatabase, tabla: string, id: string): Promise<boolean> {
  const enCola = await db.getFirstAsync<{ n: number }>(
    'SELECT count(*) AS n FROM sync_queue WHERE entidad_id = ?;',
    id,
  );
  if ((enCola?.n ?? 0) > 0) return false;
  if (!(await columnasDe(db, tabla)).has('sync_status')) return true;
  const fila = await db.getFirstAsync<{ sync_status: string }>(`SELECT sync_status FROM ${tabla} WHERE id = ?;`, id);
  return fila === null || fila.sync_status === 'synced';
}

/** `id` locales de una tabla para un predio (o todos los predios con `predioId` nulo). */
export async function idsLocales(db: TxDatabase, tabla: string, predioId: string | null): Promise<string[]> {
  let sql: string;
  switch (tabla) {
    case 'predios':
      sql = predioId === null ? 'SELECT id FROM predios;' : 'SELECT id FROM predios WHERE id = ?;';
      break;
    case 'fotografias':
      sql = `SELECT f.id FROM fotografias f JOIN observaciones o ON o.id = f.observacion_id
             WHERE o.predio_id = ?;`;
      break;
    case 'predicciones_ia':
      sql = `SELECT pr.id FROM predicciones_ia pr JOIN fotografias f ON f.id = pr.fotografia_id
             JOIN observaciones o ON o.id = f.observacion_id WHERE o.predio_id = ?;`;
      break;
    default:
      sql = `SELECT id FROM ${tabla} WHERE predio_id = ?;`;
  }
  const filas =
    predioId === null
      ? await db.getAllAsync<{ id: string }>(sql)
      : await db.getAllAsync<{ id: string }>(sql, predioId);
  return filas.map((f) => f.id);
}
