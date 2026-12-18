/**
 * Sincronización de DESCARGA incremental (Fase 8, SPEC §2 "Sincronización de descarga",
 * CLAUDE.md §5.3). Corre después de subir la cola:
 *
 * 1. Perfil propio y catálogo SAG (este último se reemplaza completo si cambió `max(updated_at)`).
 * 2. Predios visibles (propios y asignados). Si se perdió el acceso a un predio ya sincronizado,
 *    se purgan sus datos locales y sus fotos cifradas.
 * 3. Por predio y por tabla, en orden referencial y en páginas, las filas posteriores al cursor
 *    guardado en `app_meta`. Nunca sobrescribe filas locales `pending`/`error` ni con entradas
 *    en `sync_queue`.
 * 4. Reconciliación de borrados remotos comparando los `id` (solo filas locales sincronizadas).
 *
 * Mejoras finales (QA 2026-12): las primeras páginas de las tablas de un predio se piden en
 * paralelo y se aplican en orden referencial; cada tabla relee `MARGEN_CURSOR_MS` antes de su
 * cursor (una fila confirmada tarde, con `updated_at` anterior al de otra ya vista, no se pierde:
 * aplicar de nuevo es idempotente) y la sincronización rápida (`reconciliar: false`, señales
 * Realtime y tras guardar) omite el paso 4, que queda para la periódica.
 */
import { retirarColaDePredio } from '@/db/repositories/retiroCola';
import { reemplazarCatalogo, versionCatalogo } from '@/db/repositories/catalogo';
import { guardarPerfilDescargado } from '@/db/repositories/perfil';
import { runInTransaction, type TxDatabase } from '@/db/transaction';
import { aplicarFila, columnasDe, idsLocales, puedeSobrescribir } from '@/services/sync/descargaLocal';
import type { EstadoSolicitudAgronomo, PlaguicidaSag, RolUsuario } from '@/types/fase8';

export const TABLAS_DESCARGA = [
  'predios',
  'subparcelas',
  'observaciones',
  'fotografias',
  'predicciones_ia',
  'tratamientos',
  'predio_profesionales',
  'alertas_roya',
  'alertas_roya_recibidas',
] as const;
export type TablaDescarga = (typeof TABLAS_DESCARGA)[number];

export const PAGINA = 200;
/** Margen con que se relee antes del cursor guardado (orden de confirmación ≠ orden de `updated_at`). */
export const MARGEN_CURSOR_MS = 5_000;

export type Resultado<T> = { ok: true; datos: T } | { ok: false; status: number | null; mensaje: string };

export interface FilaCambio {
  cursor_at: string;
  id: string;
  fila: Record<string, unknown>;
}

export interface PerfilRemoto {
  usuario_id: string;
  rol: RolUsuario;
  nombre_visible: string | null;
  telefono: string | null;
  estado_solicitud_agronomo: EstadoSolicitudAgronomo;
  registro_profesional: string | null;
  /** Opcional: un servidor sin la migración 20261126000001 no lo envía. */
  motivo_rechazo_agronomo?: string | null;
  /** Opcional por la misma razón: `mi_perfil` lo entrega desde 20261126000001. */
  solicitud_agronomo_at?: string | null;
  updated_at: string | null;
}

export interface DescargaRemota {
  perfilPropio(): Promise<Resultado<PerfilRemoto | null>>;
  versionCatalogo(): Promise<Resultado<string | null>>;
  catalogo(): Promise<Resultado<(PlaguicidaSag & { updated_at: string })[]>>;
  idsPredios(): Promise<Resultado<string[]>>;
  cambios(
    tabla: TablaDescarga,
    predioId: string,
    desde: string | null,
    desdeId: string | null,
    limite: number,
  ): Promise<Resultado<FilaCambio[]>>;
  ids(tabla: Exclude<TablaDescarga, 'predios'>, predioId: string): Promise<Resultado<string[]>>;
}

export interface DescargaDeps {
  db: TxDatabase;
  remoto: DescargaRemota;
  /** Borra una foto cifrada local (purga al perder el acceso o al reconciliar borrados). */
  borrarArchivo: (localPath: string) => void;
  now: () => Date;
  /** `false`: sincronización rápida, sin reconciliar borrados remotos (por defecto, `true`). */
  reconciliar?: boolean;
}

export interface ResumenDescarga {
  filas: number;
  omitidas: number;
  borradas: number;
  prediosPurgados: number;
  catalogoActualizado: boolean;
}

export class DescargaInterrumpidaError extends Error {
  constructor(readonly status: number | null, mensaje: string) {
    super(mensaje);
    this.name = 'DescargaInterrumpidaError';
  }
}

function exigir<T>(r: Resultado<T>): T {
  if (!r.ok) throw new DescargaInterrumpidaError(r.status, r.mensaje);
  return r.datos;
}

const claveCursor = (tabla: string, predioId: string): string => `descarga:${tabla}:${predioId}`;

/**
 * Olvida el cursor de una tabla en un predio: la próxima descarga vuelve a pedir todas sus filas
 * (p. ej. un tratamiento cuya versión local quedó desfasada del servidor).
 */
export async function reiniciarCursor(db: TxDatabase, tabla: TablaDescarga, predioId: string): Promise<void> {
  await db.runAsync('DELETE FROM app_meta WHERE clave = ?;', claveCursor(tabla, predioId));
}

async function leerCursor(db: TxDatabase, clave: string): Promise<{ at: string; id: string } | null> {
  const row = await db.getFirstAsync<{ valor: string | null }>('SELECT valor FROM app_meta WHERE clave = ?;', clave);
  if (row?.valor == null) return null;
  try {
    const v = JSON.parse(row.valor) as { at?: unknown; id?: unknown };
    return typeof v.at === 'string' && typeof v.id === 'string' ? { at: v.at, id: v.id } : null;
  } catch {
    return null;
  }
}

async function guardarCursor(db: TxDatabase, clave: string, at: string, id: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO app_meta (clave, valor) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor;',
    clave,
    JSON.stringify({ at, id }),
  );
}

async function fotosDe(db: TxDatabase, sql: string, id: string): Promise<string[]> {
  const filas = await db.getAllAsync<{ local_path: string | null }>(sql, id);
  return filas.flatMap((f) => (f.local_path !== null ? [f.local_path] : []));
}

/** Predios locales cuyo dueño es el usuario. */
async function idsPrediosPropios(db: TxDatabase, usuarioId: string): Promise<Set<string>> {
  const filas = await db.getAllAsync<{ id: string }>('SELECT id FROM predios WHERE user_id = ?;', usuarioId);
  return new Set(filas.map((f) => f.id));
}

/** Purga un predio al que el usuario ya no tiene acceso (cascada local + fotos cifradas). */
async function purgarPredio(deps: DescargaDeps, predioId: string): Promise<void> {
  const fotos = await fotosDe(
    deps.db,
    `SELECT f.local_path FROM fotografias f JOIN observaciones o ON o.id = f.observacion_id
     WHERE o.predio_id = ?;`,
    predioId,
  );
  await runInTransaction(deps.db, async (txn) => {
    // Las entradas de la cola del subárbol (también las de la Fase 8) quedarían huérfanas.
    await retirarColaDePredio(txn, predioId);
    await txn.runAsync('DELETE FROM predios WHERE id = ?;', predioId);
    await txn.runAsync("DELETE FROM app_meta WHERE clave LIKE 'descarga:%:' || ?;", predioId);
  });
  for (const f of fotos) deps.borrarArchivo(f);
}

/** `a` posterior a `b` en el orden (cursor_at, id) del servidor. */
function posterior(a: { at: string; id: string }, b: { at: string; id: string } | null): boolean {
  if (b === null) return true;
  const ta = Date.parse(a.at);
  const tb = Date.parse(b.at);
  return ta !== tb ? ta > tb : a.id > b.id;
}

async function existeLocal(db: TxDatabase, tabla: TablaDescarga, id: string): Promise<boolean> {
  // `tabla` proviene de la lista fija TABLAS_DESCARGA.
  return (await db.getFirstAsync<{ id: string }>(`SELECT id FROM ${tabla} WHERE id = ?;`, id)) !== null;
}

/** Primera página de una tabla, desde `MARGEN_CURSOR_MS` antes del cursor guardado. */
function primeraPagina(
  deps: DescargaDeps,
  tabla: TablaDescarga,
  predioId: string,
  cursor: { at: string; id: string } | null,
): Promise<Resultado<FilaCambio[]>> {
  const desde = cursor === null ? null : new Date(Date.parse(cursor.at) - MARGEN_CURSOR_MS).toISOString();
  return deps.remoto.cambios(tabla, predioId, desde, null, PAGINA);
}

async function descargarTabla(
  deps: DescargaDeps,
  tabla: TablaDescarga,
  predioId: string,
  resumen: ResumenDescarga,
  inicio: { cursor: { at: string; id: string } | null; pagina: Promise<Resultado<FilaCambio[]>> },
): Promise<void> {
  const columnas = await columnasDe(deps.db, tabla);
  const clave = claveCursor(tabla, predioId);
  let cursor = inicio.cursor;
  /** Lo ya visto: dentro del margen solo se aplican filas que aún no existen localmente. */
  const visto = inicio.cursor;
  let solicitud: Promise<Resultado<FilaCambio[]>> | null = inicio.pagina;
  for (;;) {
    const pagina = exigir(
      await (solicitud ?? deps.remoto.cambios(tabla, predioId, cursor?.at ?? null, cursor?.id ?? null, PAGINA)),
    );
    solicitud = null;
    if (pagina.length === 0) return;
    const ahora = deps.now().toISOString();
    await runInTransaction(deps.db, async (txn) => {
      for (const c of pagina) {
        if (!posterior({ at: c.cursor_at, id: c.id }, visto) && (await existeLocal(txn, tabla, c.id))) continue;
        if (await puedeSobrescribir(txn, tabla, c.id)) {
          await aplicarFila(txn, tabla, columnas, c.fila, ahora);
          resumen.filas += 1;
        } else {
          resumen.omitidas += 1;
        }
      }
      const ultima = pagina[pagina.length - 1] as FilaCambio;
      const nuevo = { at: ultima.cursor_at, id: ultima.id };
      // Con el margen, una página puede terminar antes del cursor guardado: nunca retrocede.
      if (posterior(nuevo, cursor)) {
        await guardarCursor(txn, clave, nuevo.at, nuevo.id);
        cursor = nuevo;
      }
    });
    if (pagina.length < PAGINA) return;
  }
}

/** Borra las filas locales sincronizadas que ya no existen en el servidor. */
async function reconciliar(
  deps: DescargaDeps,
  tabla: Exclude<TablaDescarga, 'predios'>,
  predioId: string,
  resumen: ResumenDescarga,
): Promise<void> {
  const remotos = new Set(exigir(await deps.remoto.ids(tabla, predioId)));
  const sobrantes = (await idsLocales(deps.db, tabla, predioId)).filter((id) => !remotos.has(id));
  for (const id of sobrantes) {
    if (!(await puedeSobrescribir(deps.db, tabla, id))) continue;
    const fotos =
      tabla === 'fotografias'
        ? await fotosDe(deps.db, 'SELECT local_path FROM fotografias WHERE id = ?;', id)
        : tabla === 'observaciones'
          ? await fotosDe(deps.db, 'SELECT local_path FROM fotografias WHERE observacion_id = ?;', id)
          : [];
    // `tabla` proviene de la lista fija TABLAS_DESCARGA.
    await deps.db.runAsync(`DELETE FROM ${tabla} WHERE id = ?;`, id);
    for (const f of fotos) deps.borrarArchivo(f);
    resumen.borradas += 1;
  }
}

export async function descargar(deps: DescargaDeps): Promise<ResumenDescarga> {
  const resumen: ResumenDescarga = { filas: 0, omitidas: 0, borradas: 0, prediosPurgados: 0, catalogoActualizado: false };
  const { db, remoto } = deps;

  const perfil = exigir(await remoto.perfilPropio());
  if (perfil !== null) await guardarPerfilDescargado(db, perfil, deps.now().toISOString());

  const versionRemota = exigir(await remoto.versionCatalogo());
  if (versionRemota !== null && versionRemota !== (await versionCatalogo(db))) {
    await reemplazarCatalogo(db, exigir(await remoto.catalogo()));
    resumen.catalogoActualizado = true;
  }

  const visibles = new Set(exigir(await remoto.idsPredios()));
  // Solo el agricultor tiene predios propios (migración 20261217000001): si la cuenta ya no lo es,
  // sus predios propios se purgan aunque tengan cambios sin enviar, que Supabase rechazaría siempre.
  const propiosOcultos =
    perfil !== null && perfil.rol !== 'agricultor' ? await idsPrediosPropios(db, perfil.usuario_id) : new Set<string>();
  for (const id of await idsLocales(db, 'predios', null)) {
    if (!visibles.has(id) && (propiosOcultos.has(id) || (await puedeSobrescribir(db, 'predios', id)))) {
      await purgarPredio(deps, id);
      resumen.prediosPurgados += 1;
    }
  }

  for (const predioId of visibles) {
    // Las primeras páginas de todas las tablas viajan en paralelo; se aplican en orden referencial.
    const inicios = [];
    for (const tabla of TABLAS_DESCARGA) {
      const cursor = await leerCursor(db, claveCursor(tabla, predioId));
      inicios.push({ tabla, cursor, pagina: primeraPagina(deps, tabla, predioId, cursor) });
    }
    try {
      for (const { tabla, cursor, pagina } of inicios) {
        await descargarTabla(deps, tabla, predioId, resumen, { cursor, pagina });
      }
    } finally {
      // Si una tabla interrumpe, las demás solicitudes ya lanzadas no dejan rechazos sin atender.
      await Promise.allSettled(inicios.map((i) => i.pagina));
    }
    if (deps.reconciliar === false) continue;
    // Borrados de hijos a padres para no tropezar con las FK locales.
    for (const tabla of [...TABLAS_DESCARGA].reverse()) {
      if (tabla !== 'predios') await reconciliar(deps, tabla, predioId, resumen);
    }
  }
  return resumen;
}
