import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PrescripcionDetalle } from '@/components/revision/PrescripcionDetalle';
import { PantallaVacia } from '@/components/StatusScreens';
import { TratamientoForm } from '@/components/TratamientoForm';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/status-badge';
import { deleteTratamiento } from '@/db/repositories/borrado';
import { listObservacionesDePredio } from '@/db/repositories/predios';
import { getTratamiento } from '@/db/repositories/tratamientos';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useEliminar } from '@/hooks/useEliminar';
import { useGuardarTratamiento } from '@/hooks/useGuardarTratamiento';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useRolPredio } from '@/hooks/useRolPredio';
import { mensajeAmigable } from '@/lib/mensajes';
import { formatearFecha } from '@/services/format';

export default function EditarTratamientoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { eliminando, confirmarYEliminar } = useEliminar();

  const query = useCallback(async () => {
    const tratamiento = await getTratamiento(db, userId, id);
    if (tratamiento === null) return null;
    return { tratamiento, observaciones: await listObservacionesDePredio(db, tratamiento.predio_id) };
  }, [db, userId, id]);
  const { state, reload } = useLocalQuery(query);
  const rol = useRolPredio(state.status === 'ready' ? state.data?.tratamiento.predio_id : null);
  const observaciones = state.status === 'ready' && state.data !== null ? state.data.observaciones : [];
  const { errores, errorGeneral, guardando, guardar } = useGuardarTratamiento(
    { tipo: 'editar', id },
    observaciones.map((o) => o.id),
  );

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir el tratamiento"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Tratamiento no encontrado" descripcion="Puede que se haya eliminado." />;

  const t = state.data.tratamiento;
  // Fase 8: las prescripciones son inmutables; solo el dueño edita sus registros previos.
  if (t.estado !== 'historico' || rol !== 'dueno') {
    return (
      <View className="flex-1 bg-background">
        <OfflineBanner />
        <PrescripcionDetalle
          tratamiento={t}
          puedeAplicar={rol === 'dueno'}
          puedeAnular={rol === 'agronomo' && t.estado === 'prescrito'}
          onAplicado={reload}
        />
      </View>
    );
  }
  return (
    <View className="flex-1 bg-background">
      <TratamientoForm
        cabecera={<OfflineBanner />}
        encabezado={<StatusBadge tipo="sync" estado={t.sync_status} />}
        inicial={{
          producto: t.producto ?? '',
          ingrediente: t.ingrediente_activo_snap ?? '',
          dosis: t.dosis ?? '',
          fecha: t.fecha_aplicacion ?? undefined,
          notas: t.notas ?? '',
          observacion_id: t.observacion_id,
        }}
        observaciones={observaciones}
        errores={errores}
        errorGeneral={errorGeneral}
        guardando={guardando}
        titulo="Guardar cambios"
        onGuardar={(v) => void guardar(v)}
        pie={
          <Button
            variant="destructive-outline"
            loading={eliminando}
            loadingText="Eliminando…"
            onPress={() =>
              confirmarYEliminar({
                titulo: '¿Eliminar este tratamiento?',
                mensaje: `${t.producto_mostrado ?? 'Tratamiento'}${t.fecha_aplicacion !== null ? ` · aplicado el ${formatearFecha(t.fecha_aplicacion)}` : ''}`,
                borrar: (tx, uid) => deleteTratamiento(tx, uid, t.id),
                alTerminar: () => router.back(),
              })
            }
          >
            Eliminar tratamiento
          </Button>
        }
      />
    </View>
  );
}
