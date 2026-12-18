/**
 * Notificación LOCAL inmediata de las alertas de roya amarilla cercanas que llegan con la
 * descarga (CLAUDE.md §2: sin push remoto ni código en segundo plano). Reutiliza el permiso que
 * el usuario dio en la tarjeta de riesgo: aquí nunca se pide. Cada alerta se avisa una sola vez
 * (`notificada_at`); sin permiso quedan pendientes y se ven igual en la tarjeta de Inicio.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { marcarNotificadas, pendientesDeNotificar } from '@/db/repositories/alertaRoya';
import { AVISO_ALERTA_CERCANA_BREVE, textoDistancia, type AlertaRoyaRecibidaVista } from '@/types/alertaRoya';

export const CANAL_ALERTA_CERCANA = 'alerta-roya-cercana';
/** Marca en `data` para abrir el Dashboard al tocarla (ver `useAvisosRiesgo`). */
export const TIPO_ALERTA_CERCANA = 'alerta-roya-cercana';

type Notif = Pick<
  typeof Notifications,
  'getPermissionsAsync' | 'setNotificationChannelAsync' | 'scheduleNotificationAsync'
>;

type Db = Pick<SQLiteDatabase, 'getFirstAsync' | 'getAllAsync' | 'runAsync'>;

export function contenidoAlerta(a: AlertaRoyaRecibidaVista): Notifications.NotificationContentInput {
  return {
    title: `Roya amarilla a ${textoDistancia(a.distancia_km_aprox)} de ${a.predio_nombre}`,
    body: `Revisa tu cultivo. ${AVISO_ALERTA_CERCANA_BREVE}`,
    data: { tipo: TIPO_ALERTA_CERCANA, predioId: a.predio_id },
  };
}

/** Notifica las alertas vigentes aún no avisadas. Devuelve cuántas notificó. */
export async function notificarAlertasRecibidas(
  db: Db,
  userId: string,
  now: Date = new Date(),
  n: Notif = Notifications,
): Promise<number> {
  const pendientes = await pendientesDeNotificar(db, userId, now);
  if (pendientes.length === 0 || !(await n.getPermissionsAsync()).granted) return 0;
  if (Platform.OS === 'android') {
    await n.setNotificationChannelAsync(CANAL_ALERTA_CERCANA, {
      name: 'Roya amarilla cercana',
      description: 'Roya amarilla confirmada por un agrónomo cerca de tus predios.',
      importance: AndroidImportance.HIGH,
    });
  }
  const avisadas: string[] = [];
  for (const a of pendientes) {
    await n.scheduleNotificationAsync({ content: contenidoAlerta(a), trigger: { channelId: CANAL_ALERTA_CERCANA } });
    avisadas.push(a.id);
  }
  await marcarNotificadas(db, avisadas, now);
  return avisadas.length;
}
