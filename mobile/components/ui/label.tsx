import { type TextProps } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { cn } from '@/lib/utils';

/** Etiqueta de campo. Usar `nativeID` y, en el campo, `accessibilityLabelledBy` con el mismo id. */
export function Label({ className, ...props }: TextProps & { className?: string }) {
  return <Text className={cn('text-sm font-semibold text-seccion', className)} {...props} />;
}
