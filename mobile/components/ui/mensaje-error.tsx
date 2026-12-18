/**
 * Mensaje de error (UI Etapa 1). Reemplaza los bloques `bg-destructive-soft p-3` copiados en
 * cada formulario.
 * - `bloque` (por defecto): error general de una operación, con ícono, anunciado como alerta.
 * - `campo`: error bajo un campo concreto (texto rojo, sin caja).
 * Sin `children` (o vacío) no dibuja nada.
 */
import { CircleExclamationPoint } from 'lucide-react-native';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export function MensajeError({
  children,
  variante = 'bloque',
  className,
  testID,
}: {
  children: string | null | undefined;
  variante?: 'bloque' | 'campo';
  className?: string;
  testID?: string;
}) {
  if (children === null || children === undefined || children === '') return null;
  if (variante === 'campo') {
    return (
      <Text testID={testID} className={cn('text-sm text-destructive', className)}>
        {children}
      </Text>
    );
  }
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={children}
      className={cn('flex-row gap-2.5 rounded-lg border border-destructive bg-destructive-soft p-3', className)}
    >
      <CircleExclamationPoint size={20} color={paleta.destructive} />
      <Text className="flex-1 text-sm font-medium leading-5 text-destructive">{children}</Text>
    </View>
  );
}
