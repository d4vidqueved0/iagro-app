import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { cn } from '@/lib/utils';

/**
 * Opción de un grupo de selección única (envolver el grupo en una vista con
 * `accessibilityRole="radiogroup"`). Objetivo táctil de 48 px.
 * - `contorno`: la opción elegida se marca con borde y fondo verde claro (listas largas).
 * - `relleno`: la opción elegida se pinta con el color primario (pocas opciones, decisiones).
 */
const radioVariants = cva('min-h-12 justify-center rounded-lg border border-input bg-card px-3 py-2 active:opacity-80', {
  variants: {
    variante: { contorno: '', relleno: '' },
    seleccionada: { true: '', false: '' },
  },
  compoundVariants: [
    { variante: 'contorno', seleccionada: true, className: 'border-2 border-primary bg-success-soft' },
    { variante: 'relleno', seleccionada: true, className: 'border-primary bg-primary' },
  ],
  defaultVariants: { variante: 'contorno', seleccionada: false },
});

const radioTextVariants = cva('text-base text-foreground', {
  variants: {
    variante: { contorno: '', relleno: '' },
    seleccionada: { true: 'font-semibold', false: '' },
  },
  compoundVariants: [
    { variante: 'contorno', seleccionada: true, className: 'text-primary' },
    { variante: 'relleno', seleccionada: true, className: 'text-primary-foreground' },
  ],
  defaultVariants: { variante: 'contorno', seleccionada: false },
});

export type RadioOptionProps = Pick<VariantProps<typeof radioVariants>, 'variante'> & {
  seleccionada: boolean;
  onPress: () => void;
  className?: string;
  numberOfLines?: number;
  /** Nombre para TalkBack cuando `children` no es un texto simple (p. ej. etiqueta + descripción). */
  accessibilityLabel?: string;
  /** Explicación adicional que TalkBack lee después del nombre. */
  accessibilityHint?: string;
  /** Un texto se pinta con el estilo de la variante; otro nodo se muestra tal cual. */
  children: ReactNode;
};

export function RadioOption({
  variante,
  seleccionada,
  onPress,
  className,
  numberOfLines,
  accessibilityLabel,
  accessibilityHint,
  children,
}: RadioOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected: seleccionada }}
      onPress={onPress}
      className={cn(radioVariants({ variante, seleccionada }), className)}
    >
      {typeof children === 'string' ? (
        <Text className={radioTextVariants({ variante, seleccionada })} numberOfLines={numberOfLines}>
          {children}
        </Text>
      ) : (
        children
      )}
    </Pressable>
  );
}
