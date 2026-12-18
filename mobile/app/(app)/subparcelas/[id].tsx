import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { SubparcelaEditor } from '@/components/mapa/SubparcelaEditor';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PantallaVacia } from '@/components/StatusScreens';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { deleteSubparcela } from '@/db/repositories/borrado';
import { getPredio } from '@/db/repositories/predios';
import { aGeo, getSubparcela, listSubparcelasDePredio, updateSubparcela } from '@/db/repositories/subparcelas';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useEliminar } from '@/hooks/useEliminar';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { centroDe } from '@/services/geo/estiloMapa';
import { limiteDePredio } from '@/services/geo/limitePredio';

export default function EditarSubparcelaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();
  const { eliminando, confirmarYEliminar } = useEliminar();

  const query = useCallback(async () => {
    const sub = await getSubparcela(db, userId, id);
    if (sub === null) return null;
    const otras = (await listSubparcelasDePredio(db, userId, sub.predio_id))
      .filter((s) => s.id !== sub.id)
      .map(aGeo);
    const predio = await getPredio(db, userId, sub.predio_id);
    return { sub, geo: aGeo(sub), otras, limite: limiteDePredio(predio?.limite_geojson ?? null) };
  }, [db, userId, id]);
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
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Subparcela no encontrada" descripcion="Puede que se haya eliminado." />;

  const { sub, geo, otras, limite } = state.data;
  return (
    <View className="flex-1 bg-background">
      <SubparcelaEditor
        cabecera={<OfflineBanner />}
        encabezado={<StatusBadge tipo="sync" estado={sub.sync_status} />}
        mensajeExito="Cambios guardados"
        inicial={{ nombre: sub.nombre, variedad: sub.variedad_trigo, fechaSiembra: sub.fecha_siembra, geometria: geo.geometria }}
        existentes={otras}
        limite={limite}
        centro={centroDe(geo.geometria)}
        titulo="Guardar cambios"
        onGuardar={async (input) => {
          await updateSubparcela(db, userId, sub.id, input);
          solicitar();
          router.back();
        }}
        pie={
          <Button
            variant="destructive-outline"
            loading={eliminando}
            loadingText="Eliminando…"
            onPress={() =>
              confirmarYEliminar({
                titulo: `¿Eliminar «${sub.nombre}»?`,
                mensaje: 'Las observaciones vinculadas se conservan, sin subparcela asociada.',
                borrar: (tx, uid) => deleteSubparcela(tx, uid, sub.id),
                alTerminar: () => router.back(),
              })
            }
          >
            Eliminar subparcela
          </Button>
        }
      />
    </View>
  );
}
