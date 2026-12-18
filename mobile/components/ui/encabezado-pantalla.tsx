/**
 * Encabezado de las pestañas (UX Etapa A): título de pantalla grande (`text-2xl font-bold
 * tracking-tight`), subtítulo opcional y una acción a la derecha. Reserva el inset superior
 * (barra de estado / cámara frontal), porque las pestañas ocultan el header de React Navigation.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export interface EncabezadoPantallaProps {
  titulo: string;
  subtitulo?: string;
  accion?: ReactNode;
  className?: string;
}

export function EncabezadoPantalla({ titulo, subtitulo, accion, className }: EncabezadoPantallaProps) {
  const { top } = useSafeAreaInsets();
  return (
    <View
      className={cn('flex-row items-center gap-3 border-b border-border bg-background px-4 pb-3', className)}
      style={{ paddingTop: top + 12 }}
    >
      <View className="flex-1 gap-0.5">
        <Text variant="titulo" numberOfLines={2}>
          {titulo}
        </Text>
        {subtitulo ? <Text variant="meta">{subtitulo}</Text> : null}
      </View>
      {accion}
    </View>
  );
}
