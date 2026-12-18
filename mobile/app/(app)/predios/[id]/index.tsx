import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Camera, Map, MapPin, Ruler, SearchX, Users } from 'lucide-react-native';
import { useCallback } from 'react';
import { ScrollView, View } from 'react-native';

import { HeaderAccion } from '@/components/HeaderAccion';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SeccionObservaciones } from '@/components/predio/SeccionesPredio';
import { PantallaVacia } from '@/components/StatusScreens';
import { TratamientosList } from '@/components/TratamientosList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FilaNavegacion } from '@/components/ui/fila-navegacion';
import { GrupoLista } from '@/components/ui/grupo-lista';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { deletePredio } from '@/db/repositories/borrado';
import { getPredio, listObservacionesDePredio } from '@/db/repositories/predios';
import { listSubparcelasDePredio } from '@/db/repositories/subparcelas';
import { listTratamientosDePredio } from '@/db/repositories/tratamientos';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useEliminar } from '@/hooks/useEliminar';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useRolPredio } from '@/hooks/useRolPredio';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { plural } from '@/lib/plural';
import { textoSuperficiePredio } from '@/services/geo/superficie';

/**
 * Ficha del predio. UX Etapa B: una sola acción principal (nueva observación), accesos
 * secundarios agrupados en una tarjeta, secciones con estado vacío y la eliminación separada
 * al final de la pantalla.
 */
export default function PredioDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { version } = useSync();
  const { eliminando, confirmarYEliminar } = useEliminar();

  const query = useCallback(async () => {
    void version; // Recarga los estados tras cada sincronización.
    const predio = await getPredio(db, userId, id);
    if (predio === null) return null;
    const [observaciones, tratamientos, subparcelas] = await Promise.all([
      listObservacionesDePredio(db, predio.id),
      listTratamientosDePredio(db, userId, predio.id),
      listSubparcelasDePredio(db, userId, predio.id),
    ]);
    return { predio, observaciones, tratamientos, subparcelas };
  }, [db, userId, id, version]);
  const { state, reload } = useLocalQuery(query);
  const rol = useRolPredio(id);
  const esDueno = rol === 'dueno';

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir el predio"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) {
    return (
      <EmptyState
        pantallaCompleta
        icono={SearchX}
        titulo="Predio no encontrado"
        descripcion="Se eliminó o ya no tienes acceso."
        accion={{ etiqueta: 'Volver al inicio', onPress: () => router.replace('/'), variante: 'outline' }}
      />
    );
  }

  const { predio, observaciones, tratamientos, subparcelas } = state.data;
  const params = { id: predio.id };
  const nuevaObservacion = () => router.push({ pathname: '/predios/[id]/observaciones/nueva', params });
  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          title: predio.nombre,
          headerRight: esDueno
            ? () => (
                <HeaderAccion texto="Editar" onPress={() => router.push({ pathname: '/predios/[id]/editar', params })} />
              )
            : undefined,
        }}
      />
      <OfflineBanner />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        <Card className="gap-3">
          <View className="flex-row items-center gap-2">
            <Ruler size={16} color={paleta.meta} />
            <Text variant="cuerpo" className="flex-1">
              {textoSuperficiePredio(predio.limite_geojson, predio.superficie_ha, subparcelas)}
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            <MapPin size={16} color={paleta.meta} />
            <Text variant="cuerpo" className="flex-1">
              {predio.lat !== null && predio.lng !== null
                ? `${predio.lat.toFixed(5)}, ${predio.lng.toFixed(5)}`
                : 'Sin ubicación registrada'}
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            <StatusBadge tipo="sync" estado={predio.sync_status} />
            {rol !== null && !esDueno && (
              <Badge variant="outline">
                Acceso profesional (agrónomo)
              </Badge>
            )}
          </View>
        </Card>

        {esDueno && (
          <Button size="lg" icono={Camera} onPress={nuevaObservacion}>
            Nueva observación de campo
          </Button>
        )}

        <GrupoLista>
          <FilaNavegacion
            plana
            icono={Map}
            titulo="Mapa 3D y subparcelas"
            detalle={subparcelas.length > 0 ? plural(subparcelas.length, 'subparcela delimitada', 'subparcelas delimitadas') : 'Aún sin subparcelas'}
            onPress={() => router.push({ pathname: '/predios/[id]/mapa', params })}
          />
          {esDueno && (
            <FilaNavegacion
              plana
              icono={Users}
              titulo="Profesionales del predio"
              detalle="Invita a tu agrónomo"
              onPress={() => router.push({ pathname: '/predios/[id]/profesionales', params })}
            />
          )}
        </GrupoLista>

        <SeccionObservaciones observaciones={observaciones} onNueva={esDueno ? nuevaObservacion : undefined} />

        {/* Fase 8: los tratamientos los prescribe el agrónomo desde una observación aceptada. */}
        <TratamientosList tratamientos={tratamientos} />

        {esDueno && (
          <View className="mt-4 gap-2 border-t border-border pt-5">
            <Text variant="meta">Eliminar el predio borra también todo lo registrado en él.</Text>
            <Button
              variant="destructive-outline"
              loading={eliminando}
              loadingText="Eliminando…"
              onPress={() =>
                confirmarYEliminar({
                  titulo: `¿Eliminar «${predio.nombre}»?`,
                  mensaje:
                    `Se eliminarán también ${plural(subparcelas.length, 'subparcela')}, ` +
                    `${plural(observaciones.length, 'observación', 'observaciones')} con sus fotos y resultados, ` +
                    `y ${plural(tratamientos.length, 'tratamiento')}.`,
                  borrar: (tx, uid) => deletePredio(tx, uid, predio.id),
                  alTerminar: () => router.replace('/'),
                })
              }
            >
              Eliminar predio
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
