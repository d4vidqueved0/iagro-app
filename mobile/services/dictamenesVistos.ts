/**
 * «Dictamen nuevo» en el historial del agricultor (Mejoras V3): dictámenes que aún no abrió.
 * Se guarda en `app_meta` la lista de claves `observacionId:fecha_revision` ya vistas (local, no
 * se sincroniza). La primera vez en el teléfono todo lo existente cuenta como visto, igual que
 * los avisos locales (`services/avisosLocales.ts`).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { guardarLista, leerLista } from '@/services/avisosLocales';
import { claveDictamen } from '@/services/filtroObservaciones';
import type { EstadoRevision } from '@/types/fase8';

const CLAVE = 'observaciones.dictamenes_vistos';
/** Tope de la lista guardada: se conservan las más recientes. */
const MAXIMO = 500;

type Db = Pick<SQLiteDatabase, 'getFirstAsync' | 'runAsync'>;
type DbConteo = Db & Pick<SQLiteDatabase, 'getAllAsync'>;

/** Claves vistas. Si nunca se guardó, registra `actuales` como vistas y las devuelve. */
export async function leerDictamenesVistos(db: Db, actuales: readonly string[]): Promise<Set<string>> {
  const lista = await leerLista(db, CLAVE);
  if (lista === null) {
    await guardarLista(db, CLAVE, actuales.slice(-MAXIMO));
    return new Set(actuales);
  }
  return new Set(lista);
}

/** Marca un dictamen como visto (al abrir la observación). */
export async function marcarDictamenVisto(db: Db, clave: string): Promise<void> {
  const lista = (await leerLista(db, CLAVE)) ?? [];
  if (lista.includes(clave)) return;
  await guardarLista(db, CLAVE, [...lista, clave].slice(-MAXIMO));
}

/**
 * Dictámenes que el usuario aún no abrió en sus propias observaciones: el círculo de la pestaña
 * Observaciones del agricultor. Se recalcula tras cada sincronización y al volver a las pestañas.
 */
export async function contarDictamenesNuevos(db: DbConteo, userId: string): Promise<number> {
  const filas = await db.getAllAsync<{ id: string; estado_revision: EstadoRevision; fecha_revision: string | null }>(
    `SELECT id, estado_revision, fecha_revision FROM observaciones
     WHERE user_id = ? AND estado_revision <> 'pendiente_revision' AND fecha_revision IS NOT NULL;`,
    userId,
  );
  const claves = filas.flatMap((f) => {
    const c = claveDictamen(f);
    return c === null ? [] : [c];
  });
  const vistos = await leerDictamenesVistos(db, claves);
  return claves.filter((c) => !vistos.has(c)).length;
}
