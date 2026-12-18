/**
 * Fotos de predios asignados (Fase 8, SPEC §2 "Sincronización de descarga"): se descargan al
 * abrir la observación, de a una (cuidando los 4 GB de RAM), verificando el SHA-256 registrado
 * y guardándolas cifradas en el almacenamiento privado, como las fotos propias. El JPEG en claro
 * nunca se escribe a disco.
 */
import type { TxDatabase } from '@/db/transaction';
import type { FotografiaLocal } from '@/types/local';

export interface FotosRemotasDeps {
  db: TxDatabase;
  /** Descarga el binario del bucket privado (RLS: dueño o profesional asignado). */
  descargar: (storagePath: string) => Promise<Uint8Array<ArrayBuffer> | null>;
  sha256: (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;
  guardarCifrada: (fotografiaId: string, jpeg: Uint8Array) => Promise<string>;
}

export type ResultadoFoto = 'descargada' | 'no_disponible' | 'hash_distinto';

/** Fotos de la observación que existen en el servidor pero aún no en este dispositivo. */
export function fotosPorDescargar(fotos: readonly FotografiaLocal[]): FotografiaLocal[] {
  return fotos.filter((f) => f.local_path === null && f.storage_path !== null && f.sync_status === 'synced');
}

export async function descargarFoto(deps: FotosRemotasDeps, foto: FotografiaLocal): Promise<ResultadoFoto> {
  if (foto.storage_path === null) return 'no_disponible';
  let jpeg: Uint8Array<ArrayBuffer> | null = await deps.descargar(foto.storage_path);
  if (jpeg === null) return 'no_disponible';
  try {
    if ((await deps.sha256(jpeg)) !== foto.sha256_hash) return 'hash_distinto';
    const localPath = await deps.guardarCifrada(foto.id, jpeg);
    // Solo si la fila sigue sin archivo (una descarga paralela o un borrado no la pisan).
    await deps.db.runAsync(
      'UPDATE fotografias SET local_path = ? WHERE id = ? AND local_path IS NULL;',
      localPath,
      foto.id,
    );
    return 'descargada';
  } finally {
    jpeg.fill(0);
    jpeg = null;
  }
}

/** Descarga secuencial (nunca en paralelo) de las fotos pendientes de una observación. */
export async function descargarFotosDeObservacion(
  deps: FotosRemotasDeps,
  fotos: readonly FotografiaLocal[],
): Promise<{ descargadas: number; fallidas: number }> {
  let descargadas = 0;
  let fallidas = 0;
  for (const f of fotosPorDescargar(fotos)) {
    try {
      if ((await descargarFoto(deps, f)) === 'descargada') descargadas += 1;
      else fallidas += 1;
    } catch {
      fallidas += 1;
    }
  }
  return { descargadas, fallidas };
}
