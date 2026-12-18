/**
 * Llave de cifrado de la base SQLCipher local, guardada en SecureStore (Android Keystore).
 * 32 bytes aleatorios → 64 caracteres hex, usados como llave raw (`PRAGMA key = "x'…'"`).
 */
import { getRandomBytesAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import { SECURE_STORE_OPTIONS } from '@/services/secureStorage';

const DB_KEY_NAME = 'roya.db.key';
const KEY_BYTES = 32;
const HEX_KEY_PATTERN = /^[0-9a-f]{64}$/;

export function isValidHexKey(value: string): boolean {
  return HEX_KEY_PATTERN.test(value);
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function generateKey(): Promise<string> {
  const key = bytesToHex(await getRandomBytesAsync(KEY_BYTES));
  await SecureStore.setItemAsync(DB_KEY_NAME, key, SECURE_STORE_OPTIONS);
  return key;
}

export async function getOrCreateDbKey(): Promise<string> {
  const stored = await SecureStore.getItemAsync(DB_KEY_NAME, SECURE_STORE_OPTIONS);
  if (stored !== null && isValidHexKey(stored)) {
    return stored;
  }
  return generateKey();
}

/** Genera una llave nueva (se usa al borrar la base por cambio de usuario). */
export async function rotateDbKey(): Promise<string> {
  await SecureStore.deleteItemAsync(DB_KEY_NAME, SECURE_STORE_OPTIONS);
  return generateKey();
}
