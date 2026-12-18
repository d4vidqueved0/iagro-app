/**
 * Título de sección dentro de una pantalla (UX Etapa B): `Text variant="seccion"`, contador
 * opcional como metadato y una acción a la derecha (p. ej. «Agregar»).
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export function EncabezadoSeccion({
  titulo,
  contador,
  accion,
  className,
}: {
  titulo: string;
  contador?: number;
  accion?: ReactNode;
  className?: string;
}) {
  return (
    <View className={cn('min-h-12 flex-row items-center gap-2', className)}>
      <View className="flex-1 flex-row items-center gap-2">
        <Text variant="seccion">{titulo}</Text>
        {contador !== undefined && (
          <View className="min-w-6 items-center rounded-full bg-muted px-2 py-0.5">
            <Text variant="meta" className="text-seccion">
              {String(contador)}
            </Text>
          </View>
        )}
      </View>
      {accion}
    </View>
  );
}
