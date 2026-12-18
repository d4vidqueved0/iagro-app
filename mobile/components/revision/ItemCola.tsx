/**
 * Fila de la cola de revisión del agrónomo (Mejoras V3): encabezado de grupo con contador, o la
 * tarjeta de la observación con los días de espera (ámbar desde `DIAS_ESPERA_ALERTA`) y, si el
 * predio tiene una alerta de roya cercana vigente, «Alerta cercana». Toda la tarjeta abre la
 * observación: el dictamen se emite allí, tras ver las fotos (nunca desde la lista).
 */
import { Clock, TriangleAlert } from 'lucide-react-native';
import { View } from 'react-native';

import { textoCultivo } from '@/components/observacion/TarjetaCultivo';
import { TarjetaObservacion, type ChipTarjeta } from '@/components/observacion/TarjetaObservacion';
import { Text } from '@/components/ui/text';
import { plural } from '@/lib/plural';
import { DIAS_ESPERA_ALERTA, textoEspera, type FilaCola } from '@/services/prioridadBandeja';

export function ItemCola({ fila, onAbrir }: { fila: FilaCola; onAbrir: (id: string) => void }) {
  if (fila.tipo === 'grupo') {
    return (
      <View className="flex-row items-baseline justify-between pt-2">
        <Text variant="seccion">{fila.titulo}</Text>
        <Text variant="meta">{plural(fila.cantidad, 'observación', 'observaciones')}</Text>
      </View>
    );
  }
  const { dato } = fila;
  const chips: ChipTarjeta[] = [
    { texto: textoEspera(fila.dias), variante: fila.dias >= DIAS_ESPERA_ALERTA ? 'warning' : 'secondary', icono: Clock },
  ];
  if (fila.alertaCercana) chips.push({ texto: 'Alerta cercana', variante: 'destructive', icono: TriangleAlert });
  return (
    <TarjetaObservacion
      predio={dato.predio_nombre}
      fecha={dato.fecha_observacion}
      notas={dato.notas}
      revision={dato.estado_revision}
      sync={dato.sync_status}
      cultivo={textoCultivo(
        dato.subparcela_nombre !== null && dato.subparcela_area_hectareas !== null
          ? { nombre: dato.subparcela_nombre, area_hectareas: dato.subparcela_area_hectareas }
          : null,
        dato.variedad_trigo_snap,
      )}
      claseIa={dato.clase_ia}
      chips={chips}
      onPress={() => onAbrir(dato.id)}
    />
  );
}
