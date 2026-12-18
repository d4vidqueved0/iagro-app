import { Pressable } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { cn } from '@/lib/utils';

interface HeaderAccionProps {
  texto: string;
  onPress: () => void;
  disabled?: boolean;
}

/** Acción de texto para `headerLeft`/`headerRight` del Stack, con objetivo táctil de 48 px. */
export function HeaderAccion({ texto, onPress, disabled = false }: HeaderAccionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      className={cn('h-12 justify-center px-2 active:opacity-60', disabled && 'opacity-50')}
    >
      <Text className="text-base font-semibold text-primary">{texto}</Text>
    </Pressable>
  );
}
