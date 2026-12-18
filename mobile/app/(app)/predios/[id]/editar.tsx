import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PredioForm } from '@/components/PredioForm';
import { PantallaVacia } from '@/components/StatusScreens';
import { getPredio, updatePredio } from '@/db/repositories/predios';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { superficieLimiteHa } from '@/services/geo/superficie';

export default function EditarPredioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();

  const query = useCallback(async () => {
    const p = await getPredio(db, userId, id);
    if (p === null) return null;
    return { predio: p, areaHa: superficieLimiteHa(p.limite_geojson) };
  }, [db, userId, id]);
  const { state, reload } = useLocalQuery(query);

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
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Predio no encontrado" descripcion="Puede que se haya eliminado." />;

  const { predio } = state.data;
  return (
    <View className="flex-1 bg-background">
      <PredioForm
        cabecera={<OfflineBanner />}
        textoGuardar="Guardar cambios"
        mensajeExito="Cambios guardados"
        superficieLimiteHa={state.data.areaHa}
        inicial={{ nombre: predio.nombre, superficie_ha: predio.superficie_ha }}
        onGuardar={async (input) => {
          await updatePredio(db, userId, predio.id, input);
          solicitar();
          router.back();
        }}
      />
    </View>
  );
}
