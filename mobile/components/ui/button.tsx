import { cva, type VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

/** Objetivo táctil mínimo de 48 px (`min-h-12`) en todos los tamaños. */
const buttonVariants = cva('flex-row items-center justify-center gap-2 rounded-lg px-4', {
  variants: {
    variant: {
      default: 'bg-primary',
      /** Secundario: relleno suave sin borde (el borde de 1 px queda para tarjetas e inputs). */
      outline: 'bg-primary/10',
      destructive: 'bg-destructive',
      /** Acción destructiva secundaria (eliminar), siempre tras una confirmación. */
      'destructive-outline': 'border border-destructive bg-card',
      ghost: 'bg-transparent',
    },
    size: {
      default: 'min-h-12 py-2',
      lg: 'min-h-14 py-3',
      icon: 'h-12 w-12 px-0',
    },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

const buttonTextVariants = cva('text-base font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      outline: 'text-primary',
      destructive: 'text-destructive-foreground',
      'destructive-outline': 'text-destructive',
      ghost: 'text-primary',
    },
  },
  defaultVariants: { variant: 'default' },
});

const COLOR_INDICADOR = {
  default: paleta.primaryForeground,
  outline: paleta.primary,
  destructive: paleta.destructiveForeground,
  'destructive-outline': paleta.destructive,
  ghost: paleta.primary,
} as const;

export type ButtonProps = Omit<PressableProps, 'children'> &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    textClassName?: string;
    loading?: boolean;
    /**
     * Etiqueta mientras `loading` (p. ej. «Guardando…»). Se muestra junto al indicador y pasa a
     * ser la etiqueta accesible, así TalkBack lee la acción en curso (UI-4). Sin ella se conserva
     * la etiqueta normal, nunca un botón sin texto.
     */
    loadingText?: string;
    /** Ícono de lucide a la izquierda del texto (se colorea según la variante). */
    icono?: LucideIcon;
    /** Un texto se envuelve en `<Text>` con el color de la variante; otro nodo se pinta tal cual. */
    children: ReactNode;
  };

export function Button({
  variant,
  size,
  className,
  textClassName,
  loading = false,
  loadingText,
  icono: Icono,
  disabled = false,
  children,
  accessibilityLabel,
  ...props
}: ButtonProps) {
  const inactivo = disabled === true || loading;
  const color = COLOR_INDICADOR[variant ?? 'default'];
  const esTexto = typeof children === 'string';
  const textoVisible = loading && loadingText !== undefined ? loadingText : children;
  const etiqueta = loading && loadingText !== undefined ? loadingText : accessibilityLabel;
  return (
    <Pressable
      accessibilityRole="button"
      // Sin `busy`: TalkBack lo anunciaba como «ocupado» (UI-4); la etiqueta ya dice qué pasa.
      accessibilityState={{ disabled: inactivo }}
      accessibilityLabel={etiqueta}
      disabled={inactivo}
      className={cn(buttonVariants({ variant, size }), inactivo && 'opacity-60', 'active:opacity-80', className)}
      {...props}
    >
      {loading ? (
        <ActivityIndicator testID="button-cargando" size="small" color={color} />
      ) : Icono !== undefined ? (
        <Icono size={20} color={color} />
      ) : null}
      {esTexto || (loading && loadingText !== undefined) ? (
        size === 'icon' && loading ? null : (
          <Text className={cn(buttonTextVariants({ variant }), textClassName)}>{textoVisible}</Text>
        )
      ) : loading ? null : (
        children
      )}
    </Pressable>
  );
}

export { buttonTextVariants, buttonVariants };
