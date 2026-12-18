/**
 * Motor de sincronización idempotente (CLAUDE.md §5.3, SPEC §Fase 3).
 *
 * Orden: predios → subparcelas → observaciones → (binario + fila) fotografías → tratamientos;
 * después los borrados (Storage y fila), de hijos a padres.
 * Un registro solo se marca sincronizado tras HTTP 200/201 (y, para fotos, la subida
 * verificada en Storage). Repetir la ejecución con la misma cola no duplica nada:
 * todo se envía como `UPSERT ... ON CONFLICT (id)` con el UUID generado en el cliente.
 */
import {
  cerrarEntrada,
  liberar,
  listarListas,
  marcarBloqueada,
  marcarEnProceso,
  marcarError,
  primeraNoSincronizada,
  recuperarEnProceso,
  reprogramar,
} from '@/db/repositories/syncQueue';
import { completarClima } from '@/services/sync/clima';
import { descargar, reiniciarCursor } from '@/services/sync/descarga';
import { clasificar, describir, esperaMs } from '@/services/sync/errors';
import {
  dependenciasFase8,
  enviarFase8,
  esEntidadFase8,
  parsearFase8,
  type OperacionFase8,
} from '@/services/sync/fase8';
import { dependencias, mapearPayload, PayloadInvalidoError, type FilaRemota } from '@/services/sync/mappers';
import { enviarFotografia } from '@/services/sync/photoUpload';
import {
  resumenVacio,
  type RemoteResult,
  type ResumenSync,
  type SyncDeps,
  type TablaBorrable,
} from '@/services/sync/types';
import type { SyncQueueItem } from '@/types/local';

type Resultado =
  | { kind: 'enviado' }
  | { kind: 'bloqueado' }
  | { kind: 'reprogramado' }
  | { kind: 'error' }
  | { kind: 'sin_red' };

function parsearPayload(item: SyncQueueItem): Record<string, unknown> {
  const parsed: unknown = JSON.parse(item.payload);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new PayloadInvalidoError(item.entidad, 'no es un objeto');
  }
  return parsed as Record<string, unknown>;
}

async function enviar(deps: SyncDeps, fila: FilaRemota): Promise<RemoteResult> {
  return fila.tabla === 'fotografias' ? enviarFotografia(deps, fila) : deps.remoto.upsert(fila);
}

/**
 * Borrado remoto: primero los objetos de Storage (su política exige que el predio aún exista),
 * después la fila. Ambos pasos son idempotentes, así que un reintento parcial es seguro.
 */
async function borrarRemoto(deps: SyncDeps, borrado: Borrado): Promise<RemoteResult> {
  const fotos = await deps.remoto.borrarFotos(borrado.storagePaths);
  if (!fotos.ok) return fotos;
  return deps.remoto.borrar(borrado.tabla, borrado.id);
}

interface Borrado {
  tabla: TablaBorrable;
  id: string;
  storagePaths: string[];
}

const TABLAS_BORRABLES: readonly string[] = [
  'predios',
  'subparcelas',
  'observaciones',
  'fotografias',
  'tratamientos',
];

function mapearBorrado(item: SyncQueueItem, payload: Record<string, unknown>): Borrado {
  if (!TABLAS_BORRABLES.includes(item.entidad)) {
    throw new PayloadInvalidoError(item.entidad, 'no admite borrado desde la app');
  }
  const paths = payload.storage_paths ?? [];
  if (!Array.isArray(paths) || !paths.every((p): p is string => typeof p === 'string' && p !== '')) {
    throw new PayloadInvalidoError(item.entidad, 'storage_paths inválido');
  }
  return { tabla: item.entidad as TablaBorrable, id: item.entidad_id, storagePaths: paths };
}

type Preparado =
  | { kind: 'upsert'; fila: FilaRemota; dependencias: string[] }
  | { kind: 'fase8'; op: OperacionFase8; dependencias: string[] }
  | { kind: 'delete'; borrado: Borrado };

function preparar(item: SyncQueueItem): Preparado {
  const payload = parsearPayload(item);
  if (esEntidadFase8(item.entidad)) {
    if (item.operacion !== 'upsert') throw new PayloadInvalidoError(item.entidad, 'solo se envía');
    const op = parsearFase8(item.entidad, payload);
    return { kind: 'fase8', op, dependencias: dependenciasFase8(op) };
  }
  if (item.operacion === 'delete') return { kind: 'delete', borrado: mapearBorrado(item, payload) };
  return {
    kind: 'upsert',
    fila: mapearPayload(item.entidad, payload),
    dependencias: dependencias(item.entidad, payload),
  };
}

/** Predio del tratamiento local si NO es `historico`; `null` si es histórico o no existe. */
async function predioDeTratamientoNoHistorico(db: SyncDeps['db'], tratamientoId: string): Promise<string | null> {
  const fila = await db.getFirstAsync<{ estado: string; predio_id: string }>(
    'SELECT estado, predio_id FROM tratamientos WHERE id = ?;',
    tratamientoId,
  );
  // Sin fila local no hay nada que proteger: se deja seguir el flujo normal.
  return fila === null || fila.estado === 'historico' ? null : fila.predio_id;
}

async function procesar(deps: SyncDeps, item: SyncQueueItem): Promise<Resultado> {
  const { db } = deps;
  let op: Preparado;
  try {
    op = preparar(item);
  } catch (error) {
    await marcarError(db, item, error instanceof Error ? error.message : String(error));
    return { kind: 'error' };
  }

  if (op.kind !== 'delete') {
    const padre = await primeraNoSincronizada(db, op.dependencias, item.id);
    if (padre !== null) {
      await marcarBloqueada(db, item, padre);
      return { kind: 'bloqueado' };
    }
  }

  // Un upsert directo de `tratamientos` solo es válido para los `historico` (RLS). Una entrada de
  // otro estado (p. ej. la que dejaba el borrado de una observación antes de la corrección) nunca
  // podrá subir: sus columnas las escriben las RPC de prescripción/aplicación, y el servidor ya
  // tiene el dato. Se cierra sin enviar (la fila queda `synced` para que la descarga pueda
  // sobrescribirla) y se reinicia el cursor de tratamientos del predio: así la próxima descarga
  // vuelve a traer la versión del servidor aunque su `updated_at` sea anterior al cursor.
  if (op.kind === 'upsert' && op.fila.tabla === 'tratamientos') {
    const predioId = await predioDeTratamientoNoHistorico(db, item.entidad_id);
    if (predioId !== null) {
      if (await cerrarEntrada(db, item, deps.now())) await reiniciarCursor(db, 'tratamientos', predioId);
      return { kind: 'enviado' };
    }
  }

  if (!(await marcarEnProceso(db, item))) return { kind: 'reprogramado' }; // Cambió mientras tanto.

  let r: RemoteResult;
  try {
    if (op.kind === 'upsert') r = await enviar(deps, op.fila);
    else if (op.kind === 'fase8') r = await enviarFase8(deps.remoto, op.op);
    else r = await borrarRemoto(deps, op.borrado);
  } catch (error) {
    r = { ok: false, status: null, mensaje: error instanceof Error ? error.message : String(error) };
  }

  if (r.ok) {
    const storagePath =
      op.kind === 'upsert' && op.fila.tabla === 'fotografias' ? op.fila.fila.storage_path : null;
    await cerrarEntrada(db, item, deps.now(), storagePath);
    // Si la revisión cambió, la entrada sigue pendiente con el payload nuevo.
    return { kind: 'enviado' };
  }

  const tipo = clasificar(r);
  if (tipo === 'red') {
    await liberar(db, item);
    return { kind: 'sin_red' };
  }
  if (tipo === 'transitorio') {
    const proximo = new Date(deps.now().getTime() + esperaMs(item.intentos + 1));
    await reprogramar(db, item, describir(r), proximo);
    return { kind: 'reprogramado' };
  }
  await marcarError(db, item, describir(r));
  return { kind: 'error' };
}

export async function syncAll(deps: SyncDeps): Promise<ResumenSync> {
  const resumen = resumenVacio();
  await recuperarEnProceso(deps.db);

  const sesion = await deps.remoto.asegurarSesion();
  if (!sesion.ok) {
    resumen.interrumpida = describir(sesion);
    return resumen;
  }

  try {
    resumen.climaCompletado = await completarClima(deps);
  } catch (error) {
    // El clima es complementario: un fallo aquí no detiene la sincronización.
    console.warn('No se pudo completar el clima', error);
  }

  for (const item of await listarListas(deps.db, deps.now())) {
    const r = await procesar(deps, item);
    if (r.kind === 'enviado') resumen.enviados += 1;
    else if (r.kind === 'bloqueado') resumen.bloqueados += 1;
    else if (r.kind === 'reprogramado') resumen.reprogramados += 1;
    else if (r.kind === 'error') resumen.errores += 1;
    else {
      resumen.interrumpida = 'Se perdió la conexión; el resto queda pendiente.';
      break;
    }
  }

  // Fase 8: después de subir, descarga lo visible (propio y asignado). Nunca pisa lo pendiente.
  if (deps.descarga !== undefined && resumen.interrumpida === null) {
    try {
      const r = await descargar({ db: deps.db, now: deps.now, ...deps.descarga });
      resumen.descargadas = r.filas;
    } catch (error) {
      resumen.errorDescarga = error instanceof Error ? error.message : String(error);
    }
  }
  return resumen;
}
