/**
 * Almacenamiento de la sesión de Supabase Auth sobre `expo-secure-store`.
 *
 * SecureStore advierte fallos con valores > 2048 bytes y una sesión de Supabase
 * (access + refresh token + usuario) suele superarlo. Por eso el valor se divide
 * en trozos (`<clave>.0`, `<clave>.1`, …) y se guarda el número de trozos en
 * `<clave>.count`. Todo queda dentro de SecureStore (Android Keystore).
 */
import * as SecureStore from 'expo-secure-store';

/** Tamaño máximo de cada trozo (margen bajo el límite de 2048 bytes). */
export const CHUNK_SIZE = 1800;

export interface KeyValueBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

/** Interfaz compatible con `SupportedStorage` de supabase-js. */
export interface AsyncKeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureStoreBackend: KeyValueBackend = {
  getItemAsync: (key) => SecureStore.getItemAsync(key, SECURE_STORE_OPTIONS),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value, SECURE_STORE_OPTIONS),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key, SECURE_STORE_OPTIONS),
};

/** SecureStore solo acepta claves con caracteres alfanuméricos, `.`, `-` y `_`. */
function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

function parseCount(raw: string | null): number | null {
  if (raw === null) return null;
  const count = Number.parseInt(raw, 10);
  return Number.isInteger(count) && count >= 0 ? count : null;
}

function splitIntoChunks(value: string): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }
  return chunks.length > 0 ? chunks : [''];
}

export function createChunkedStorage(backend: KeyValueBackend): AsyncKeyValueStorage {
  const countKey = (base: string): string => `${base}.count`;
  const chunkKey = (base: string, i: number): string => `${base}.${i}`;

  return {
    async getItem(key) {
      const base = sanitizeKey(key);
      const count = parseCount(await backend.getItemAsync(countKey(base)));
      if (count === null) return null;

      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await backend.getItemAsync(chunkKey(base, i));
        // Valor incompleto (escritura interrumpida): se trata como inexistente.
        if (part === null) return null;
        parts.push(part);
      }
      return parts.join('');
    },

    async setItem(key, value) {
      const base = sanitizeKey(key);
      const previous = parseCount(await backend.getItemAsync(countKey(base))) ?? 0;
      const chunks = splitIntoChunks(value);

      for (const [i, chunk] of chunks.entries()) {
        await backend.setItemAsync(chunkKey(base, i), chunk);
      }
      await backend.setItemAsync(countKey(base), String(chunks.length));

      for (let i = chunks.length; i < previous; i += 1) {
        await backend.deleteItemAsync(chunkKey(base, i));
      }
    },

    async removeItem(key) {
      const base = sanitizeKey(key);
      const count = parseCount(await backend.getItemAsync(countKey(base))) ?? 0;
      await backend.deleteItemAsync(countKey(base));
      for (let i = 0; i < count; i += 1) {
        await backend.deleteItemAsync(chunkKey(base, i));
      }
    },
  };
}

export const chunkedSecureStorage = createChunkedStorage(secureStoreBackend);
