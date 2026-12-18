/**
 * Control segmentado (UX Etapa C): pestañas internas de una pantalla (p. ej. Bandeja / Catálogo
 * SAG / Tratamientos). Cada segmento mide ≥ 48 px, se anuncia como pestaña y marca la elegida
 * con fondo blanco y texto en negrita (no solo con color).
 */
import { Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { cn } from '@/lib/utils';

export interface OpcionSegmento<T extends string> {
  valor: T;
  etiqueta: string;
}

export function Segmentos<T extends string>({
  opciones,
  valor,
  onCambiar,
  className,
}: {
  opciones: readonly OpcionSegmento<T>[];
  valor: T;
  onCambiar: (valor: T) => void;
  className?: string;
}) {
  return (
    <View accessibilityRole="tablist" className={cn('flex-row gap-1 rounded-xl bg-muted p-1', className)}>
      {opciones.map((o) => {
        const elegida = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            accessibilityRole="tab"
            accessibilityState={{ selected: elegida }}
            onPress={() => onCambiar(o.valor)}
            className={cn(
              'min-h-12 flex-1 items-center justify-center rounded-lg px-1 active:opacity-70',
              elegida && 'border border-border bg-card',
            )}
          >
            {/* Con letra grande, una etiqueta larga pasa a dos líneas en vez de cortarse. */}
            <Text
              numberOfLines={2}
              className={cn('text-center text-sm', elegida ? 'font-bold text-primary' : 'font-medium text-cuerpo')}
            >
              {o.etiqueta}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
