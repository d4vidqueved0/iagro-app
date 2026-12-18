import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { posicionUsuario } from '@/components/mapa/BotonUbicacion';
import { SubparcelaEditor } from '@/components/mapa/SubparcelaEditor';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PantallaVacia } from '@/components/StatusScreens';
import { getPredio } from '@/db/repositories/predios';
import { aGeo, createSubparcela, listSubparcelasDePredio } from '@/db/repositories/subparcelas';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { CENTRO_POR_DEFECTO, centroDe } from '@/services/geo/estiloMapa';
import { limiteDePredio } from '@/services/geo/limitePredio';
import type { PosicionGeo } from '@/types/forms';

/**
 * Centro inicial del rectángulo (Bloque 2): coordenadas del predio, una subparcela existente o,
 * si no hay datos geográficos, la ubicación GPS del usuario (sin red también funciona). El centro
 * por defecto queda solo como último recurso.
 */
async function centroInicial(
  predio: { lat: number | null; lng: number | null },
  existentes: readonly { geometria: Parameters<typeof centroDe>[0] }[],
): Promise<PosicionGeo> {
  if (predio.lat !== null && predio.lng !== null) return [predio.lng, predio.lat];
  const primera = existentes[0];
  if (primera !== undefined) return centroDe(primera.geometria);
  try {
    const pos = await posicionUsuario();
    return typeof pos === 'string' ? CENTRO_POR_DEFECTO : pos;
  } catch {
    return CENTRO_POR_DEFECTO; // Sin permiso de ubicación.
  }
}

export default function NuevaSubparcelaScreen() {
  const { id: predioId } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();

  const query = useCallback(async () => {
    const predio = await getPredio(db, userId, predioId);
    if (predio === null) return null;
    const existentes = (await listSubparcelasDePredio(db, userId, predio.id)).map(aGeo);
    return {
      predio,
      existentes,
      limite: limiteDePredio(predio.limite_geojson),
      centro: await centroInicial(predio, existentes),
    };
  }, [db, userId, predioId]);
  const { state, reload } = useLocalQuery(query);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir el editor"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Predio no encontrado" descripcion="Puede que se haya eliminado." />;

  const { predio, existentes, limite, centro } = state.data;
  return (
    <View className="flex-1 bg-background">
      <SubparcelaEditor
        cabecera={<OfflineBanner />}
        mensajeExito="Subparcela guardada en el teléfono"
        inicial={{ nombre: '', variedad: '', fechaSiembra: null, geometria: null }}
        existentes={existentes}
        limite={limite}
        centro={centro}
        titulo="Guardar subparcela"
        onGuardar={async (input) => {
          await createSubparcela(db, userId, predio.id, input);
          solicitar();
          router.back();
        }}
      />
    </View>
  );
}
