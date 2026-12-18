/**
 * Notificaciones LOCALES programadas de riesgo de roya amarilla (CLAUDE.md §2 y §5.12): sin push
 * remoto ni código en segundo plano. El permiso se pide solo desde la tarjeta de riesgo, tras
 * explicar para qué sirve.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { formatearFechaHora } from '@/services/format';
import { planificarAvisos } from '@/services/avisosRiesgo';
import { AVISO_NOTIFICACION_RIESGO, type VentanaRiesgo } from '@/types/riesgo';

export const CANAL_RIESGO = 'riesgo-roya';
/** Marca en `data` para reconocer los avisos de riesgo y abrir el Dashboard al tocarlos. */
export const TIPO_AVISO_RIESGO = 'riesgo-roya';

type Notif = Pick<
  typeof Notifications,
  | 'getPermissionsAsync'
  | 'requestPermissionsAsync'
  | 'setNotificationChannelAsync'
  | 'getAllScheduledNotificationsAsync'
  | 'cancelScheduledNotificationAsync'
  | 'scheduleNotificationAsync'
>;

export async function asegurarCanal(n: Notif = Notifications): Promise<void> {
  if (Platform.OS !== 'android') return;
  await n.setNotificationChannelAsync(CANAL_RIESGO, {
    name: 'Riesgo de roya amarilla',
    description: 'Clima favorable para la roya amarilla (pronóstico Open-Meteo).',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function permisoConcedido(n: Notif = Notifications): Promise<boolean> {
  return (await n.getPermissionsAsync()).granted;
}

/** Pide el permiso (Android 13+ lo exige). El canal debe existir antes de pedirlo. */
export async function pedirPermiso(n: Notif = Notifications): Promise<boolean> {
  await asegurarCanal(n);
  if (await permisoConcedido(n)) return true;
  return (await n.requestPermissionsAsync()).granted;
}

function esDelPredio(req: Notifications.NotificationRequest, predioId: string | null): boolean {
  const data: unknown = req.content.data;
  if (typeof data !== 'object' || data === null) return false;
  const d = data as Record<string, unknown>;
  return d.tipo === TIPO_AVISO_RIESGO && (predioId === null || d.predioId === predioId);
}

/** Cancela los avisos programados de un predio (o de todos con `null`). */
export async function cancelarAvisos(predioId: string | null, n: Notif = Notifications): Promise<void> {
  const programadas = await n.getAllScheduledNotificationsAsync();
  for (const req of programadas) {
    if (esDelPredio(req, predioId)) await n.cancelScheduledNotificationAsync(req.identifier);
  }
}

/** Cancela los avisos de predios que ya no están en el teléfono (p. ej. acceso revocado). */
export async function cancelarAvisosHuerfanos(predioIds: readonly string[], n: Notif = Notifications): Promise<void> {
  const vigentes = new Set(predioIds);
  const programadas = await n.getAllScheduledNotificationsAsync();
  for (const req of programadas) {
    const data = req.content.data as Record<string, unknown> | null;
    if (esDelPredio(req, null) && typeof data?.predioId === 'string' && !vigentes.has(data.predioId)) {
      await n.cancelScheduledNotificationAsync(req.identifier);
    }
  }
}

function contenido(predioId: string, predioNombre: string, v: VentanaRiesgo): Notifications.NotificationContentInput {
  return {
    title: `Riesgo alto de roya amarilla · ${predioNombre}`,
    body: `Desde ${formatearFechaHora(v.inicio)}, ~${v.horas} h favorables. ${AVISO_NOTIFICACION_RIESGO}`,
    data: { tipo: TIPO_AVISO_RIESGO, predioId, inicio: v.inicio },
  };
}

/**
 * Reprograma los avisos del predio según las ventanas evaluadas. Sin permiso no programa nada.
 * Devuelve los inicios avisados para guardarlos con la evaluación.
 */
export async function reprogramarAvisos(
  predioId: string,
  predioNombre: string,
  ventanas: readonly VentanaRiesgo[],
  avisadasPrevias: readonly string[],
  now: Date,
  n: Notif = Notifications,
): Promise<string[]> {
  if (!(await permisoConcedido(n))) return [...avisadasPrevias];
  await asegurarCanal(n);
  await cancelarAvisos(predioId, n);
  const plan = planificarAvisos(ventanas, now, avisadasPrevias);
  for (const aviso of plan.avisos) {
    await n.scheduleNotificationAsync({
      content: contenido(predioId, predioNombre, aviso.ventana),
      trigger:
        aviso.fecha === null
          ? { channelId: CANAL_RIESGO }
          :{ type: Notifications.SchedulableTriggerInputTypes.DATE, date: aviso.fecha, channelId: CANAL_RIESGO },
    });
  }
  return plan.avisadas;
}
