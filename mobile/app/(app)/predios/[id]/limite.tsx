import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { LimiteEditor } from '@/components/mapa/LimiteEditor';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PantallaVacia } from '@/components/StatusScreens';
import { EmptyState } from '@/components/ui/empty-state';
import { Text } from '@/components/ui/text';
import { getPredio, updateLimitePredio } from '@/db/repositories/predios';
import { aGeo, listSubparcelasDePredio } from '@/db/repositories/subparcelas';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { CENTRO_POR_DEFECTO } from '@/services/geo/estiloMapa';
import { rectanguloLimiteInicial } from '@/services/geo/limitePredio';
import { parsearGeometria } from '@/services/geo/poligono';

/**
 * «Ajustar límite» (solo el dueño): el mismo editor de rectángulo. Las subparcelas existentes se
 * dibujan como referencia y deben quedar dentro. Un predio antiguo sin límite parte de un cuadrado
 * con su superficie declarada (o 1 ha) en su ubicación.
 */
export default function LimitePredioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();

  const query = useCallback(async () => {
    const predio = await getPredio(db, userId, id);
    if (predio === null) return null;
    return { predio, subparcelas: (await listSubparcelasDePredio(db, userId, predio.id)).map(aGeo) };
  }, [db, userId, id]);
  const { state, reload } = useLocalQuery(query);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir el límite"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Predio no encontrado" descripcion="Puede que se haya eliminado." />;

  const { predio, subparcelas } = state.data;
  const centro = predio.lat !== null && predio.lng !== null ? ([predio.lng, predio.lat] as const) : CENTRO_POR_DEFECTO;
  const inicial =
    predio.limite_geojson !== null
      ? { geometria: parsearGeometria(predio.limite_geojson) }
      : { rect: rectanguloLimiteInicial([centro[0], centro[1]], predio.superficie_ha) };

  return (
    <View className="flex-1 bg-background">
      <LimiteEditor
        cabecera={<OfflineBanner />}
        inicial={inicial}
        subparcelas={subparcelas}
        superficieDeclaradaHa={predio.superficie_ha}
        titulo="Guardar límite"
        mensajeExito="Límite guardado en el teléfono"
        encabezado={
          <Text variant="cuerpo">
            El límite marca el contorno del campo y no muestra el estado del cultivo. Las subparcelas deben quedar dentro.
          </Text>
        }
        onGuardar={async (vertices) => {
          await updateLimitePredio(db, userId, predio.id, vertices);
          solicitar();
          router.back();
        }}
      />
    </View>
  );
}
