/**
 * Avisos locales: se muestran también con la app abierta y, al tocarlos, abren la pantalla que
 * corresponde según `data.tipo` (sin push remoto ni tareas en segundo plano):
 * - riesgo climático y roya cercana → Dashboard (Inicio);
 * - revisión (`observacionId`) → la observación; sin id (varias) → Gestión;
 * - invitaciones → agrónomos del predio (dueño, `predioId`) o la lista de invitaciones.
 */
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { CANAL_INVITACIONES } from '@/services/avisosInvitaciones';
import { TIPO_AVISO_REVISION } from '@/services/avisosRevision';
import { TIPO_ALERTA_CERCANA } from '@/services/notificacionesAlertaRoya';
import { TIPO_AVISO_RIESGO } from '@/services/notificacionesRiesgo';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type Destino =
  | { ruta: '/' | '/gestion' | '/invitaciones' }
  | { ruta: '/observaciones/[id]'; id: string }
  | { ruta: '/predios/[id]/profesionales'; id: string };

/** Pantalla a abrir al tocar un aviso local; `null` si no es de la app. */
export function destinoDeAviso(r: Notifications.NotificationResponse | null): Destino | null {
  const data: unknown = r?.notification.request.content.data;
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  const texto = (k: string): string | null => (typeof d[k] === 'string' ? (d[k] as string) : null);
  switch (d.tipo) {
    case TIPO_AVISO_RIESGO:
    case TIPO_ALERTA_CERCANA:
      return { ruta: '/' };
    case TIPO_AVISO_REVISION: {
      const id = texto('observacionId');
      return id !== null ? { ruta: '/observaciones/[id]', id } : { ruta: '/gestion' };
    }
    case CANAL_INVITACIONES: {
      const predioId = texto('predioId');
      return predioId !== null ? { ruta: '/predios/[id]/profesionales', id: predioId } : { ruta: '/invitaciones' };
    }
    default:
      return null;
  }
}

export function useAvisosRiesgo(): void {
  const router = useRouter();
  useEffect(() => {
    const abrir = (r: Notifications.NotificationResponse | null): boolean => {
      const destino = destinoDeAviso(r);
      if (destino === null) return false;
      if ('id' in destino) router.push({ pathname: destino.ruta, params: { id: destino.id } });
      else router.navigate(destino.ruta);
      return true;
    };
    // Aviso tocado con la app cerrada: se abre su pantalla al montar.
    if (abrir(Notifications.getLastNotificationResponse())) Notifications.clearLastNotificationResponse();
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      abrir(r);
    });
    return () => sub.remove();
  }, [router]);
}
