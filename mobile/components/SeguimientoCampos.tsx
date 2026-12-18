import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { Card, CardContent } from '@/components/ui/card';
import { MensajeError } from '@/components/ui/mensaje-error';
import { RadioOption } from '@/components/ui/radio-option';
import { formatearFecha } from '@/services/format';
import { ETIQUETA_TRATAMIENTO } from '@/types/fase8';
import type { TratamientoLocal } from '@/types/local';
import { DESCRIPCION_EVOLUCION, ETIQUETA_EVOLUCION, EVOLUCIONES, type EvolucionObservada } from '@/types/seguimiento';
import { productoMostrado } from '@/lib/tratamientos';

interface Props {
  tratamiento: TratamientoLocal;
  evolucion: EvolucionObservada | null;
  onChange: (e: EvolucionObservada) => void;
  error?: string | undefined;
}

/**
 * Campos de un control de tratamiento (Bloque 3): el tratamiento que se sigue y la evolución
 * observada respecto del registro anterior (selección cerrada, sin teclado).
 */
export function SeguimientoCampos({ tratamiento: t, evolucion, onChange, error }: Props) {
  const fecha = t.fecha_aplicacion ?? t.fecha_prescripcion;
  return (
    <View className="gap-3">
      <Card testID="seguimiento-tratamiento">
        <CardContent className="gap-1">
          <Text className="text-xs font-semibold text-primary">Control del tratamiento</Text>
          <Text className="text-base font-semibold text-seccion">{productoMostrado(t)}</Text>
          <Text className="text-sm leading-5 text-cuerpo">
            {ETIQUETA_TRATAMIENTO[t.estado]}
            {fecha !== null ? ` · ${formatearFecha(fecha)}` : ''}
          </Text>
        </CardContent>
      </Card>
      <SelectorEvolucion evolucion={evolucion} onChange={onChange} error={error} />
    </View>
  );
}

/** Evolución observada respecto del registro anterior (también se corrige al editar). */
export function SelectorEvolucion({
  evolucion,
  onChange,
  error,
}: Pick<Props, 'evolucion' | 'onChange' | 'error'>) {
  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-titulo">Evolución observada</Text>
      <View className="gap-2" accessibilityRole="radiogroup">
        {EVOLUCIONES.map((e) => (
          <RadioOption key={e} seleccionada={e === evolucion} onPress={() => onChange(e)} className="gap-0.5">
            <Text className="text-sm font-semibold text-titulo">{ETIQUETA_EVOLUCION[e]}</Text>
            <Text className="text-xs font-medium text-meta">{DESCRIPCION_EVOLUCION[e]}</Text>
          </RadioOption>
        ))}
      </View>
      <MensajeError variante="campo">{error}</MensajeError>
    </View>
  );
}
