/**
 * Estado de la cola y acción de sincronizar (UX Etapa C). El botón queda disponible aunque no
 * haya pendientes: sincronizar también descarga las novedades (bandeja, catálogo, dictámenes).
 * Los mensajes de error se explican en lenguaje claro; el detalle técnico vive en «Estado local».
 */
import { CircleExclamationPoint, Clock, CloudCheck, RefreshCw } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { plural } from '@/lib/plural';
import { formatearFechaHora } from '@/services/format';

export function SyncStatusBar() {
  const { sincronizando, pendientes, ultima, error, sincronizar } = useSync();
  const { isOffline } = useNetworkStatus();

  const errores = ultima?.resumen.errores ?? 0;
  const errorDescarga = ultima?.resumen.errorDescarga ?? null;
  const hayPendientes = pendientes !== null && pendientes > 0;
  return (
    <Card className="gap-3">
      <View className="flex-row items-center gap-3">
        <View className={hayPendientes ? 'h-11 w-11 items-center justify-center rounded-full bg-warning-soft' : 'h-11 w-11 items-center justify-center rounded-full bg-success-soft'}>
          {hayPendientes ? <Clock size={22} color={paleta.warningStrong} /> : <CloudCheck size={22} color={paleta.success} />}
        </View>
        <View className="flex-1 gap-0.5">
          {pendientes === null ? (
            <Skeleton className="h-5 w-3/5" />
          ) : (
            <Text variant="tarjeta">
              {hayPendientes ? `${plural(pendientes, 'registro')} esperando envío` : 'Todo enviado'}
            </Text>
          )}
          <Text variant="meta">
            {ultima !== null ? `Última sincronización: ${formatearFechaHora(ultima.fin)}` : 'Aún sin sincronizar en esta sesión'}
          </Text>
        </View>
      </View>

      {errores > 0 && (
        <Mensaje>
          {`${plural(errores, 'registro no se pudo', 'registros no se pudieron')} enviar. Revísalos en «Estado local».`}
        </Mensaje>
      )}
      {error !== null && <Mensaje aviso>{mensajeAmigable(error, 'sincronizar')}</Mensaje>}
      {errorDescarga !== null && (
        <Mensaje aviso>{`No pudimos descargar las novedades. ${mensajeAmigable(errorDescarga, 'leer')}`}</Mensaje>
      )}

      <Button
        variant="outline"
        icono={RefreshCw}
        loading={sincronizando}
        loadingText="Sincronizando…"
        disabled={isOffline}
        onPress={() => void sincronizar()}
      >
        {hayPendientes ? 'Enviar ahora' : 'Actualizar datos'}
      </Button>
      {isOffline && (
        <Text variant="meta" className="text-center">
          Sin señal de internet: tus registros se enviarán solos al recuperar la conexión.
        </Text>
      )}
    </Card>
  );
}

function Mensaje({ children, aviso = false }: { children: string; aviso?: boolean }) {
  return (
    <View className={aviso ? 'flex-row gap-2 rounded-lg bg-warning-soft p-3' : 'flex-row gap-2 rounded-lg bg-destructive-soft p-3'}>
      <CircleExclamationPoint size={18} color={aviso ? paleta.warningStrong : paleta.destructive} />
      <Text variant="cuerpo" className={aviso ? 'flex-1 text-warning-strong' : 'flex-1 text-destructive'}>
        {children}
      </Text>
    </View>
  );
}
