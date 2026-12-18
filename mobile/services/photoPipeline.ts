/**
 * Captura → redimensionar/comprimir → SHA-256 → cifrar → guardar `.enc` → borrar temporales.
 * Una foto a la vez para acotar memoria en equipos de 4 GB RAM.
 */
import { CryptoDigestAlgorithm, digest, randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { bytesToHex } from '@/services/dbKey';
import { eliminarTemporal, guardarCifrada } from '@/services/photoStorage';
import type { FotoCifrada } from '@/types/forms';

/** Lado mayor máximo tras la compresión (suficiente para el clasificador a 224 px y para revisión). */
export const LADO_MAXIMO_PX = 1600;
export const CALIDAD_JPEG = 0.7;

export interface FotoOrigen {
  uri: string;
  width: number;
  height: number;
}

/** Tamaño de salida conservando proporción; `null` si ya cabe en el límite. */
export function calcularResize(
  width: number,
  height: number,
  max: number = LADO_MAXIMO_PX,
): { width: number } | { height: number } | null {
  if (width <= 0 || height <= 0 || (width <= max && height <= max)) return null;
  return width >= height ? { width: max } : { height: max };
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return bytesToHex(new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes)));
}

export async function procesarFoto(origen: FotoOrigen): Promise<FotoCifrada> {
  let comprimidaUri: string | null = null;
  const contexto = ImageManipulator.manipulate(origen.uri);
  try {
    const resize = calcularResize(origen.width, origen.height);
    if (resize !== null) contexto.resize(resize);
    const imagen = await contexto.renderAsync();
    try {
      const guardada = await imagen.saveAsync({ compress: CALIDAD_JPEG, format: SaveFormat.JPEG });
      comprimidaUri = guardada.uri;
    } finally {
      imagen.release();
    }

    const jpeg = await new File(comprimidaUri).bytes();
    const id = randomUUID();
    const sha256 = await sha256Hex(jpeg);
    const localPath = await guardarCifrada(id, jpeg);
    return { id, localPath, sha256 };
  } finally {
    contexto.release();
    // CLAUDE.md §5.2: ningún JPEG en claro sobrevive en caché, ni siquiera si algo falló.
    eliminarTemporal(comprimidaUri);
    eliminarTemporal(origen.uri);
  }
}
