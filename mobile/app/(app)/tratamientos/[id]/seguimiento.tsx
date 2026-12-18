import { useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, History, Hourglass } from 'lucide-react-native';
import { useCallback, useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { OfflineBanner } from '@/components/OfflineBanner';
import { AntesDespues } from '@/components/seguimiento/AntesDespues';
import { LineaDeTiempo } from '@/components/seguimiento/LineaDeTiempo';
import { PantallaVacia } from '@/components/StatusScreens';
import { Button } from '@/components/ui/button';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoDetalle } from '@/components/ui/encabezado-detalle';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { FilaVacia } from '@/components/ui/fila-vacia';
import { StatusBadge } from '@/components/ui/status-badge';
import { admiteControles, getLineaDeTiempo } from '@/db/repositories/seguimiento';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useFotosRemotas } from '@/hooks/useFotosRemotas';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useRolPredio } from '@/hooks/useRolPredio';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { plural } from '@/lib/plural';
import { productoMostrado } from '@/lib/tratamientos';
import { formatearFecha } from '@/services/format';
import { antesDespues, hitosLineaDeTiempo } from '@/services/seguimiento';

/**
 * Seguimiento temporal de un tratamiento (Bloque 3, SPEC R10). La ven el agricultor y el
 * agrónomo asignado; funciona offline con los datos locales. Las fotos de predios asignados
 * que falten se descargan con conexión, igual que en el detalle de la observación. La cabecera
 * se lee igual que la ficha de la prescripción (`EncabezadoDetalle` + `StatusBadge`).
 */
export default function SeguimientoTratamientoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { version } = useSync();
  const { isOnline } = useNetworkStatus();

  const query = useCallback(async () => {
    void version;
    return getLineaDeTiempo(db, userId, id);
  }, [db, userId, id, version]);
  const { state, reload } = useLocalQuery(query);
  const linea = state.status === 'ready' ? state.data : null;
  const rol = useRolPredio(linea?.tratamiento.predio_id ?? null);
  // Todas las fotos de la línea (no solo la primera de cada observación): las de predios asignados
  // que falten se descargan con conexión.
  const fotos = useMemo(() => (linea === null ? null : Object.values(linea.fotos).flat()), [linea]);
  useFotosRemotas(fotos, reload);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir el seguimiento"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (linea === null) return <EmptyState pantallaCompleta titulo="Tratamiento no encontrado" descripcion="Puede que se haya eliminado." />;

  const t = linea.tratamiento;
  const hitos = hitosLineaDeTiempo(linea);
  const par = antesDespues(linea);
  const puedeRegistrar = rol === 'dueno' && admiteControles(t);

  return (
    <View className="flex-1 bg-background">
      <OfflineBanner />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        {/* Misma cabecera que `PrescripcionDetalle`: título, metadatos e insignias de estado y red. */}
        <EncabezadoDetalle
          antetitulo="Seguimiento del tratamiento"
          titulo={productoMostrado(t)}
          meta={[
            t.fecha_fin_carencia !== null && {
              texto: `Carencia hasta el ${formatearFecha(t.fecha_fin_carencia)}`,
              icono: Hourglass,
              tono: 'aviso',
            },
            {
              texto:
                linea.controles.length === 0
                  ? 'Sin controles registrados'
                  : plural(linea.controles.length, 'control registrado', 'controles registrados'),
              icono: History,
            },
          ]}
          badges={
            <>
              <StatusBadge tipo="tratamiento" estado={t.estado} />
              <StatusBadge tipo="sync" estado={t.sync_status} />
            </>
          }
        />

        <DisclaimerBanner variant="ia" compacto />

        {par !== null && linea.origen !== null && <AntesDespues par={par} fechaAntes={linea.origen.fecha_observacion} />}

        <EncabezadoSeccion titulo="Línea de tiempo" />
        <LineaDeTiempo hitos={hitos} fotos={linea.fotos} online={isOnline} />
        {linea.controles.length === 0 && (
          <FilaVacia icono={History} texto="Aún no hay controles" />
        )}

        {puedeRegistrar && (
          <Button
            size="lg"
            icono={Camera}
            onPress={() =>
              router.push({ pathname: '/predios/[id]/observaciones/nueva', params: { id: t.predio_id, tratamiento: t.id } })
            }
          >
            Registrar control con fotos
          </Button>
        )}
      </ScrollView>
    </View>
  );
}
