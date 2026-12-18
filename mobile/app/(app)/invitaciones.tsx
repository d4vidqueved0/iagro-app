import { useFocusEffect } from 'expo-router';
import { MailCheck, WifiOff } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SkeletonLista } from '@/components/ui/skeleton';
import { setMeta } from '@/db/repositories/meta';
import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { mensajeVisible } from '@/lib/mensajes';
import { CLAVE_INVITACIONES_PENDIENTES } from '@/services/avisosInvitaciones';
import { formatearFecha } from '@/services/format';
import { misInvitaciones, responderInvitacion, type InvitacionRecibida } from '@/services/profesionales';

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'sin_red' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'listo'; invitaciones: InvitacionRecibida[] };

/**
 * Invitaciones recibidas por el profesional (requiere conexión). Al aceptar, se descarga el predio.
 * UX Etapa C: esqueleto mientras se resuelve la red (sin el destello de «Sin conexión»), cada
 * tarjeta responde por separado y un error al responder no borra la lista (aviso breve).
 */
export default function InvitacionesScreen() {
  const { isOnline, isOffline } = useNetworkStatus();
  const { db } = useDatabase();
  const { solicitar } = useSync();
  const toast = useToast();
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [respondiendo, setRespondiendo] = useState<{ id: string; acepta: boolean } | null>(null);

  const cargar = useCallback(async () => {
    if (isOffline) {
      setEstado({ tipo: 'sin_red' });
      return;
    }
    if (!isOnline) return; // Estado de red aún desconocido: se sigue mostrando el esqueleto.
    const r = await misInvitaciones();
    setEstado(r.ok ? { tipo: 'listo', invitaciones: r.datos } : { tipo: 'error', mensaje: r.mensaje });
    // El contador de Cuenta refleja lo que se acaba de ver.
    if (r.ok) await setMeta(db, CLAVE_INVITACIONES_PENDIENTES, String(r.datos.length)).catch(() => undefined);
  }, [db, isOnline, isOffline]);

  useFocusEffect(
    useCallback(() => {
      void cargar();
    }, [cargar]),
  );

  const responder = async (inv: InvitacionRecibida, acepta: boolean): Promise<void> => {
    if (respondiendo !== null) return;
    setRespondiendo({ id: inv.asignacion_id, acepta });
    const r = await responderInvitacion(inv.asignacion_id, acepta);
    setRespondiendo(null);
    if (!r.ok) {
      toast.error(mensajeVisible(r.mensaje, 'enviar'));
      return;
    }
    toast.exito(acepta ? `Aceptaste «${inv.predio_nombre}». Se descargará para trabajar sin conexión.` : 'Invitación rechazada');
    solicitar(); // Descarga el predio recién aceptado para trabajar offline.
    await cargar();
  };

  return (
    <View className="flex-1 bg-background">
      <OfflineBanner />
      {estado.tipo === 'cargando' && <SkeletonLista filas={2} />}
      {estado.tipo === 'sin_red' && (
        <EmptyState
          pantallaCompleta
          icono={WifiOff}
          titulo="Sin señal de internet"
          descripcion="Las invitaciones se consultan con conexión."
        />
      )}
      {estado.tipo === 'error' && (
        <EmptyState
          pantallaCompleta
          tono="error"
          titulo="No pudimos cargar tus invitaciones"
          descripcion={mensajeVisible(estado.mensaje, 'enviar')}
          accion={{ etiqueta: 'Reintentar', onPress: () => void cargar() }}
        />
      )}
      {estado.tipo === 'listo' && estado.invitaciones.length === 0 && (
        <EmptyState
          pantallaCompleta
          icono={MailCheck}
          titulo="No tienes invitaciones pendientes"
          descripcion="Aparecerán cuando un agricultor te invite."
        />
      )}
      {estado.tipo === 'listo' && estado.invitaciones.length > 0 && (
        <ScrollView contentContainerClassName="gap-3 p-4">
          {estado.invitaciones.map((inv) => {
            const esta = respondiendo?.id === inv.asignacion_id;
            return (
              <Card key={inv.asignacion_id}>
                <CardHeader>
                  <CardTitle>{inv.predio_nombre}</CardTitle>
                  <CardDescription>
                    {inv.dueno_nombre ?? 'Dueño del predio'} · invitado el {formatearFecha(inv.invitado_at)}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="pt-0">
                  <Button
                    className="flex-1"
                    loading={esta && respondiendo?.acepta === true}
                    loadingText="Aceptando…"
                    disabled={respondiendo !== null && !esta}
                    onPress={() => void responder(inv, true)}
                  >
                    Aceptar
                  </Button>
                  <Button
                    className="flex-1"
                    variant="outline"
                    loading={esta && respondiendo?.acepta === false}
                    loadingText="Rechazando…"
                    disabled={respondiendo !== null && !esta}
                    onPress={() => void responder(inv, false)}
                  >
                    Rechazar
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}
