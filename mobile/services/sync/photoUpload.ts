/**
 * Envío de una fotografía: binario primero, fila después (SPEC §Fase 3).
 * 1. Descifra el `.enc` en memoria y comprueba que su SHA-256 coincide con el registrado.
 * 2. Sube a `evidencias-campo` con `upsert: true` (reintento idempotente).
 * 3. Verifica en Storage que el tamaño coincide con los bytes enviados.
 * 4. Upsert de la fila `fotografias`.
 */
import type { FilaRemota } from '@/services/sync/mappers';
import type { RemoteResult, SyncDeps } from '@/services/sync/types';

type Fallo = Extract<RemoteResult, { ok: false }>;

function permanente(mensaje: string, codigo: string): Fallo {
  // Status 422: el clasificador lo trata como permanente (no se reintenta solo).
  return { ok: false, status: 422, mensaje, codigo };
}

export async function enviarFotografia(
  deps: Pick<SyncDeps, 'db' | 'remoto' | 'leerJpeg' | 'sha256'>,
  fila: Extract<FilaRemota, { tabla: 'fotografias' }>,
): Promise<RemoteResult> {
  const local = await deps.db.getFirstAsync<{ local_path: string | null }>(
    'SELECT local_path FROM fotografias WHERE id = ?;',
    fila.fila.id ?? '',
  );
  if (local === null || local.local_path === null) {
    return permanente('No existe el archivo local de la fotografía.', 'foto_sin_archivo');
  }

  let jpeg: Uint8Array<ArrayBuffer> | null;
  try {
    jpeg = await deps.leerJpeg(local.local_path);
  } catch (error) {
    const detalle = error instanceof Error ? error.message : String(error);
    return permanente(`No se pudo descifrar la foto local: ${detalle}`, 'foto_ilegible');
  }

  try {
    if ((await deps.sha256(jpeg)) !== fila.fila.sha256_hash) {
      return permanente('La foto local no coincide con su hash registrado.', 'foto_hash_distinto');
    }

    const bytes = jpeg.byteLength;
    const subida = await deps.remoto.subirFoto(fila.fila.storage_path, jpeg);
    if (!subida.ok) return subida;

    const info = await deps.remoto.tamanoFoto(fila.fila.storage_path);
    if (!info.ok) return info;
    if (info.size !== bytes) {
      // Subida incompleta: se reintenta (la siguiente subida reemplaza el objeto).
      return {
        ok: false,
        status: 503,
        mensaje: `Tamaño en Storage (${info.size}) distinto al enviado (${bytes}).`,
        codigo: 'foto_tamano_distinto',
      };
    }
  } finally {
    jpeg = null; // Libera el JPEG en claro lo antes posible (4 GB RAM).
  }

  return deps.remoto.upsert(fila);
}
