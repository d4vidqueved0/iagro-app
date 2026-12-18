/**
 * Secciones de la ficha del predio (UX Etapa B): observaciones, con filas tocables
 * solo cuando la acción está disponible para el usuario. Sin registros, una fila vacía de una
 * línea (skill §5), no una tarjeta grande.
 */
import { useRouter } from 'expo-router';
import { Leaf } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { FilaVacia } from '@/components/ui/fila-vacia';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { formatearFechaHora } from '@/services/format';
import type { ObservacionLocal } from '@/types/local';

/** Observaciones visibles en la ficha; el historial completo está en la pestaña Observaciones. */
export const MAX_OBSERVACIONES = 5;

const CLASE_FILA = 'gap-1 rounded-2xl border border-border bg-card p-4';

export function SeccionObservaciones({
  observaciones,
  onNueva,
}: {
  observaciones: readonly ObservacionLocal[];
  /** Solo el dueño registra observaciones. */
  onNueva?: (() => void) | undefined;
}) {
  const router = useRouter();
  return (
    <View className="gap-2">
      <EncabezadoSeccion
        titulo="Observaciones"
        contador={observaciones.length}
        accion={
          observaciones.length > MAX_OBSERVACIONES ? (
            <Button variant="ghost" className="px-2" onPress={() => router.push('/observaciones')}>
              Ver todas
            </Button>
          ) : undefined
        }
      />
      {observaciones.length === 0 ? (
        <FilaVacia
          icono={Leaf}
          texto="Sin observaciones"
          accion={onNueva !== undefined ? { etiqueta: 'Registrar', onPress: onNueva } : undefined}
        />
      ) : (
        observaciones.slice(0, MAX_OBSERVACIONES).map((o) => (
          <Pressable
            key={o.id}
            accessibilityRole="button"
            className={`min-h-12 ${CLASE_FILA} gap-1.5 active:bg-muted`}
            onPress={() => router.push({ pathname: '/observaciones/[id]', params: { id: o.id } })}
          >
            <Text variant="meta">{formatearFechaHora(o.fecha_observacion)}</Text>
            <Text variant="cuerpo" className="text-titulo" numberOfLines={2}>
              {o.notas ?? 'Sin notas de campo'}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <StatusBadge tipo="revision" estado={o.estado_revision} />
              <StatusBadge tipo="sync" estado={o.sync_status} />
            </View>
          </Pressable>
        ))
      )}
    </View>
  );
}
