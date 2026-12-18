import { useRouter } from 'expo-router';
import { History } from 'lucide-react-native';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { EvolucionBadge } from '@/components/seguimiento/EvolucionBadge';
import { FilaNavegacion } from '@/components/ui/fila-navegacion';
import type { ObservacionLocal } from '@/types/local';
import { ETIQUETA_TIPO_REGISTRO } from '@/types/seguimiento';

/**
 * En el detalle de una observación que es un control de tratamiento (Bloque 3): su evolución y
 * el acceso a la línea de tiempo. No muestra nada en una detección inicial.
 */
export function ControlDeTratamiento({ obs }: { obs: ObservacionLocal }) {
  const router = useRouter();
  if (obs.tipo_registro !== 'seguimiento_tratamiento' || obs.tratamiento_id === null) return null;
  const tratamientoId = obs.tratamiento_id;
  return (
    <View className="gap-2 rounded-2xl border border-border bg-card p-4" testID="control-de-tratamiento">
      <Text className="text-xs font-semibold text-primary">{ETIQUETA_TIPO_REGISTRO.seguimiento_tratamiento}</Text>
      {obs.evolucion_observada !== null && <EvolucionBadge evolucion={obs.evolucion_observada} />}
      <FilaNavegacion
        plana
        icono={History}
        titulo="Ver línea de tiempo del tratamiento"
        detalle="Diagnóstico inicial y controles"
        className="-mx-2"
        onPress={() => router.push({ pathname: '/tratamientos/[id]/seguimiento', params: { id: tratamientoId } })}
      />
    </View>
  );
}
