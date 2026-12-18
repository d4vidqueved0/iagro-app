/**
 * Piezas comunes de los avisos LOCALES que se revisan al terminar una sincronización
 * (invitaciones, observaciones por revisar, dictámenes). CLAUDE.md §2: sin push remoto ni código
 * en segundo plano. Lo ya avisado se guarda en `app_meta` como lista JSON de claves.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getMeta, setMeta } from '@/db/repositories/meta';

export type Notif = Pick<
  typeof Notifications,
  'getPermissionsAsync' | 'setNotificationChannelAsync' | 'scheduleNotificationAsync'
>;
export type DbAvisos = Pick<SQLiteDatabase, 'getFirstAsync' | 'getAllAsync' | 'runAsync'>;

export interface Canal {
  id: string;
  nombre: string;
  descripcion: string;
}

/** Lista guardada en `app_meta`; `null` si nunca se guardó (primera revisión en el teléfono). */
export async function leerLista(db: Pick<SQLiteDatabase, 'getFirstAsync'>, clave: string): Promise<string[] | null> {
  const v = await getMeta(db, clave);
  if (v === null) return null;
  try {
    const lista: unknown = JSON.parse(v);
    return Array.isArray(lista) ? lista.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function guardarLista(db: Pick<SQLiteDatabase, 'runAsync'>, clave: string, lista: readonly string[]): Promise<void> {
  await setMeta(db, clave, JSON.stringify(lista));
}

/** Programa las notificaciones ya; sin permiso no hace nada. Devuelve cuántas programó. */
export async function notificar(
  n: Notif,
  canal: Canal,
  avisos: readonly Notifications.NotificationContentInput[],
): Promise<number> {
  if (avisos.length === 0 || !(await n.getPermissionsAsync()).granted) return 0;
  if (Platform.OS === 'android') {
    await n.setNotificationChannelAsync(canal.id, {
      name: canal.nombre,
      description: canal.descripcion,
      importance: AndroidImportance.DEFAULT,
    });
  }
  for (const content of avisos) {
    await n.scheduleNotificationAsync({ content, trigger: { channelId: canal.id } });
  }
  return avisos.length;
}

/**
 * Patrón común: con las claves actuales, notifica las nuevas y guarda las vistas. La primera vez
 * solo registra lo existente (no avisa del pasado). Sin permiso no marca nada, para avisar cuando
 * lo haya. Las claves que ya no están se descartan.
 */
export async function avisarNovedades<T>(
  db: DbAvisos,
  clave: string,
  filas: readonly T[],
  claveDe: (f: T) => string,
  avisos: (nuevas: readonly T[], vistas: ReadonlySet<string>) => Notifications.NotificationContentInput[],
  n: Notif,
  canal: Canal,
): Promise<number> {
  const previas = await leerLista(db, clave);
  const actuales = filas.map(claveDe);
  if (previas === null) {
    await guardarLista(db, clave, actuales);
    return 0;
  }
  const vistas = new Set(previas);
  const nuevas = filas.filter((f) => !vistas.has(claveDe(f)));
  if (nuevas.length === 0) {
    if (actuales.length !== previas.length) await guardarLista(db, clave, actuales.filter((c) => vistas.has(c)));
    return 0;
  }
  const enviadas = await notificar(n, canal, avisos(nuevas, vistas));
  if (enviadas === 0) return 0;
  await guardarLista(db, clave, actuales);
  return nuevas.length;
}
