/**
 * Archivos de evidencia cifrados en el almacenamiento privado de la app
 * (`<documents>/evidencias/{fotografia_id}.enc`, formato IV ‖ ciphertext ‖ tag de AES-GCM).
 * Ningún JPEG en claro se escribe aquí; las vistas previas se descifran solo en memoria.
 */
import { AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';

import { getPhotoKey } from '@/services/photoKey';

export const DIR_EVIDENCIAS = 'evidencias';
const RUTA_VALIDA = /^evidencias\/[0-9a-f-]{36}\.enc$/;
const EXTENSIONES_IMAGEN = /\.(jpe?g|png|heic|heif|webp)$/i;

export function rutaRelativa(fotografiaId: string): string {
  return `${DIR_EVIDENCIAS}/${fotografiaId}.enc`;
}

/** Evita rutas arbitrarias: solo se aceptan archivos dentro de `evidencias/`. */
function archivoEvidencia(localPath: string): File {
  if (!RUTA_VALIDA.test(localPath)) throw new Error(`Ruta de evidencia inválida: ${localPath}`);
  return new File(Paths.document, localPath);
}

function directorioEvidencias(): Directory {
  const dir = new Directory(Paths.document, DIR_EVIDENCIAS);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export async function guardarCifrada(fotografiaId: string, jpeg: Uint8Array): Promise<string> {
  directorioEvidencias();
  const sealed = await aesEncryptAsync(jpeg, await getPhotoKey());
  const localPath = rutaRelativa(fotografiaId);
  const file = archivoEvidencia(localPath);
  file.create({ overwrite: true });
  await file.write(await sealed.combined());
  return localPath;
}

async function descifrar(localPath: string): Promise<AESSealedData> {
  return AESSealedData.fromCombined(await archivoEvidencia(localPath).bytes());
}

/** JPEG en claro solo en memoria (p. ej. para subirlo en la Fase 3). */
export async function leerJpeg(localPath: string): Promise<Uint8Array> {
  return aesDecryptAsync(await descifrar(localPath), await getPhotoKey());
}

/** Data URI para `<Image>`, sin escribir el JPEG en claro a disco. */
export async function leerComoDataUri(localPath: string): Promise<string> {
  const base64 = await aesDecryptAsync(await descifrar(localPath), await getPhotoKey(), {
    output: 'base64',
  });
  return `data:image/jpeg;base64,${base64}`;
}

export function eliminarEvidencia(localPath: string): void {
  const file = archivoEvidencia(localPath);
  if (file.exists) file.delete();
}

/** Borra un archivo temporal solo si está dentro de la caché de la app. */
export function eliminarTemporal(uri: string | null | undefined): void {
  if (!uri || !uri.startsWith(Paths.cache.uri)) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Ya no existe o lo liberó el sistema.
  }
}

function recorrer(dir: Directory, visitar: (f: File) => void): void {
  for (const item of dir.list()) {
    if (item instanceof Directory) recorrer(item, visitar);
    else visitar(item);
  }
}

/** Elimina imágenes en claro que hayan quedado en caché (cámara, compresión, cierres abruptos). */
export function limpiarTemporales(): number {
  let borrados = 0;
  if (!Paths.cache.exists) return 0;
  recorrer(Paths.cache, (f) => {
    if (EXTENSIONES_IMAGEN.test(f.name)) {
      try {
        f.delete();
        borrados += 1;
      } catch {
        // Archivo en uso o ya eliminado.
      }
    }
  });
  return borrados;
}

/** Elimina `.enc` que no corresponden a ninguna fila de `fotografias` (formularios abandonados). */
export function limpiarHuerfanas(registradas: ReadonlySet<string>): number {
  const dir = new Directory(Paths.document, DIR_EVIDENCIAS);
  if (!dir.exists) return 0;
  let borrados = 0;
  for (const item of dir.list()) {
    const rel = `${DIR_EVIDENCIAS}/${item.name}`;
    if (item instanceof File && !registradas.has(rel)) {
      item.delete();
      borrados += 1;
    }
  }
  return borrados;
}

/** Borra todas las evidencias locales (al restablecer la base o cambiar de usuario). */
export function purgarEvidencias(): void {
  const dir = new Directory(Paths.document, DIR_EVIDENCIAS);
  if (dir.exists) dir.delete();
}
