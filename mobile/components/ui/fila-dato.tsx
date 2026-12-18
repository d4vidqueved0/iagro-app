/**
 * Fila clave–valor (UI Etapa 1). Unifica las filas de la prescripción y del diagnóstico local.
 * - `apilada` (por defecto): rótulo arriba y valor debajo; los textos largos no se cortan.
 * - `lineal`: rótulo a la izquierda y valor a la derecha (valores cortos o técnicos).
 * Un valor nulo o vacío no dibuja la fila. `ultima` quita el separador inferior.
 */
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export function FilaDato({
  etiqueta,
  valor,
  disposicion = 'apilada',
  ultima = false,
  seleccionable = false,
  mono = false,
  className,
}: {
  etiqueta: string;
  valor: string | number | null | undefined;
  disposicion?: 'apilada' | 'lineal';
  ultima?: boolean;
  /** Permite copiar el valor (datos para soporte técnico). */
  seleccionable?: boolean;
  /** Valor en `font-mono` (códigos, teléfonos, N° de registro; skill §5). */
  mono?: boolean;
  className?: string;
}) {
  if (valor === null || valor === undefined || valor === '') return null;
  const borde = !ultima && 'border-b border-border';
  if (disposicion === 'lineal') {
    return (
      <View className={cn('flex-row items-center justify-between gap-3 py-2.5', borde, className)}>
        <Text variant="cuerpo" className="shrink">
          {etiqueta}
        </Text>
        <Text
          variant="cuerpo"
          className={cn('shrink text-right font-semibold text-titulo', mono && 'font-mono')}
          selectable={seleccionable}
        >
          {String(valor)}
        </Text>
      </View>
    );
  }
  return (
    <View className={cn('gap-0.5 py-2.5', borde, className)}>
      <Text variant="meta">{etiqueta}</Text>
      <Text variant="cuerpo" className={cn('text-titulo', mono && 'font-mono')} selectable={seleccionable}>
        {String(valor)}
      </Text>
    </View>
  );
}
