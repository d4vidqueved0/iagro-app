/**
 * Llave AES-256-GCM para las fotografías locales (CLAUDE.md §5.2), independiente de la
 * llave de SQLCipher y guardada en SecureStore (Android Keystore).
 */
import { AESEncryptionKey } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { isValidHexKey } from '@/services/dbKey';
import { SECURE_STORE_OPTIONS } from '@/services/secureStorage';

const PHOTO_KEY_NAME = 'roya.photos.key';

let cache: Promise<AESEncryptionKey> | null = null;

async function cargarOCrear(): Promise<AESEncryptionKey> {
  const stored = await SecureStore.getItemAsync(PHOTO_KEY_NAME, SECURE_STORE_OPTIONS);
  if (stored !== null && isValidHexKey(stored)) {
    return AESEncryptionKey.import(stored, 'hex');
  }
  const key = await AESEncryptionKey.generate();
  await SecureStore.setItemAsync(PHOTO_KEY_NAME, await key.encoded('hex'), SECURE_STORE_OPTIONS);
  return key;
}

export function getPhotoKey(): Promise<AESEncryptionKey> {
  if (cache === null) {
    cache = cargarOCrear().catch((error: unknown) => {
      cache = null;
      throw error;
    });
  }
  return cache;
}

/** Se usa junto con el borrado de la base local: las fotos previas quedan ilegibles. */
export async function rotatePhotoKey(): Promise<void> {
  cache = null;
  await SecureStore.deleteItemAsync(PHOTO_KEY_NAME, SECURE_STORE_OPTIONS);
}
