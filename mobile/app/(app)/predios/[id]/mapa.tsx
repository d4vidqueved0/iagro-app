import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Layers, Pencil, Plus, SearchX, SquareDashed } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { LeyendaEstado } from '@/components/mapa/LeyendaEstado';
import { MapaPredio3D } from '@/components/mapa/MapaPredio3D';
import { MapaSeguro } from '@/components/mapa/MapaSeguro';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PantallaVacia } from '@/components/StatusScreens';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { FilaVacia } from '@/components/ui/fila-vacia';
import { Text } from '@/components/ui/text';
import { getPredio } from '@/db/repositories/predios';
import { listSubparcelasConEstado } from '@/db/repositories/subparcelas';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { usePermission } from '@/hooks/usePermission';
import { useRolPredio } from '@/hooks/useRolPredio';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';
import { textoEstado, VISUAL_ESTADO } from '@/services/geo/estadoSubparcela';
import { limiteDePredio } from '@/services/geo/limitePredio';
import { formatearHectareas } from '@/services/geo/poligono';
import { superficieLimiteHa } from '@/services/geo/superficie';

/**
 * Mapa 3D del predio. La leyenda compacta va justo debajo del mapa, para leer los colores sin
 * hacer scroll, y lleva como pie el aviso orientativo (colores y alturas derivan de la IA). Las filas
 * solo seleccionan; editar es el botón de ícono explícito (sin pulsación larga oculta). Crear y
 * editar subparcelas es solo del dueño: el agrónomo asignado ve el mapa sin esos controles.
 * `MapaSeguro` (un solo mapa montado, pausa ante la cámara) no cambia.
 */
export default function MapaPredioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { version } = useSync();
  const ubicacion = usePermission('ubicacion');
  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(null);
  // `null` mientras carga: los controles de edición no aparecen hasta confirmar que es el dueño.
  const esDueno = useRolPredio(id) === 'dueno';

  const query = useCallback(async () => {
    void version; // Recarga estados tras cada sincronización.
    const predio = await getPredio(db, userId, id);
    if (predio === null) return null;
    return {
      predio,
      limite: limiteDePredio(predio.limite_geojson),
      subparcelas: await listSubparcelasConEstado(db, userId, predio.id),
    };
  }, [db, userId, id, version]);
  const { state, reload } = useLocalQuery(query);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir el mapa"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) {
    return <EmptyState pantallaCompleta icono={SearchX} titulo="Predio no encontrado" descripcion="Puede que se haya eliminado." />;
  }

  const { predio, limite, subparcelas } = state.data;
  const areaLimite = superficieLimiteHa(predio.limite_geojson);
  const total = subparcelas.reduce((suma, s) => suma + s.area_hectareas, 0);
  const nueva = () => router.push({ pathname: '/predios/[id]/subparcelas/nueva', params: { id: predio.id } });
  const editar = (subId: string) => router.push({ pathname: '/subparcelas/[id]', params: { id: subId } });

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: `${predio.nombre} · 3D` }} />
      <OfflineBanner />
      <MapaSeguro className="mx-3 mt-3 h-[320px] rounded-2xl">
        <MapaPredio3D
          subparcelas={subparcelas}
          limite={limite}
          seleccionadaId={seleccionadaId}
          onSeleccionar={setSeleccionadaId}
          ubicacionPredio={predio.lat !== null && predio.lng !== null ? [predio.lng, predio.lat] : null}
          mostrarUsuario={ubicacion.estado === 'concedido'}
        />
      </MapaSeguro>
      {/* La leyenda lleva el aviso orientativo como pie discreto (skill §4, CLAUDE.md §1). */}
      <View className="mx-4 mt-3">
        <LeyendaEstado compacta />
      </View>
      <ScrollView contentContainerClassName="gap-3 p-4 pb-8">
        <View className="gap-0.5">
          <EncabezadoSeccion titulo="Subparcelas" contador={subparcelas.length} />
          <Text variant="meta">
            {areaLimite !== null
              ? `${formatearHectareas(total)} en subparcelas de ${formatearHectareas(areaLimite)} del predio`
              : `${formatearHectareas(total)} delimitadas en total`}
          </Text>
        </View>
        {esDueno && (
          <View className="gap-2">
            <Button icono={Plus} onPress={nueva}>
              Nueva subparcela
            </Button>
            <Button
              variant="outline"
              icono={SquareDashed}
              onPress={() => router.push({ pathname: '/predios/[id]/limite', params: { id: predio.id } })}
            >
              {limite !== null ? 'Ajustar límite del predio' : 'Delimitar el predio'}
            </Button>
          </View>
        )}
        {subparcelas.length === 0 && <FilaVacia icono={Layers} texto="Aún no hay subparcelas" />}
        {subparcelas.map((s) => {
          const elegida = s.id === seleccionadaId;
          return (
            <View
              key={s.id}
              className={cn(
                'flex-row items-center rounded-2xl border bg-card',
                elegida ? 'border-primary bg-primary-soft' : 'border-border',
              )}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${s.nombre}, ${formatearHectareas(s.area_hectareas)}, ${textoEstado(s.estado)}`}
                accessibilityHint="Resalta la subparcela en el mapa"
                accessibilityState={{ selected: elegida }}
                className="min-h-14 flex-1 flex-row items-center gap-3 py-3 pl-4 active:opacity-70"
                onPress={() => setSeleccionadaId(s.id)}
              >
                {/* Color dinámico del estado (VISUAL_ESTADO): no expresable como clase. */}
                <View className="h-4 w-4 rounded" style={{ backgroundColor: VISUAL_ESTADO[s.estado.tipo].color }} />
                <View className="flex-1 gap-0.5">
                  <Text variant="tarjeta" className="text-sm">
                    {s.nombre}
                  </Text>
                  <Text variant="meta">
                    {formatearHectareas(s.area_hectareas)} · {textoEstado(s.estado)}
                  </Text>
                </View>
              </Pressable>
              {esDueno ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${s.nombre}`}
                  hitSlop={4}
                  className="h-12 w-12 items-center justify-center rounded-full active:bg-muted"
                  onPress={() => editar(s.id)}
                >
                  <Pencil size={20} color={paleta.primary} />
                </Pressable>
              ) : (
                <View className="w-4" />
              )}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
