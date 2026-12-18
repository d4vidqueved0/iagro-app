import { cva, type VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

const badgeVariants = cva('flex-row items-center gap-1.5 self-start rounded-full border px-2.5 py-1', {
  variants: {
    variant: {
      default: 'border-primary bg-primary',
      secondary: 'border-border bg-muted',
      success: 'border-success bg-success-soft',
      warning: 'border-warning bg-warning-soft',
      destructive: 'border-destructive bg-destructive-soft',
      outline: 'border-border bg-card',
    },
  },
  defaultVariants: { variant: 'default' },
});

const badgeTextVariants = cva('text-sm font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-muted-foreground',
      success: 'text-success',
      warning: 'text-warning-strong',
      destructive: 'text-destructive',
      outline: 'text-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;

/** Color del ícono por variante: el mismo del texto, para no depender solo del fondo. */
const COLOR_ICONO: Record<BadgeVariant, string> = {
  default: paleta.primaryForeground,
  secondary: paleta.mutedForeground,
  success: paleta.success,
  warning: paleta.warningStrong,
  destructive: paleta.destructive,
  outline: paleta.foreground,
};

export function Badge({
  variant,
  className,
  icono: Icono,
  accessibilityLabel,
  children,
}: VariantProps<typeof badgeVariants> & {
  className?: string;
  /** Ícono que acompaña al texto: el estado nunca se comunica solo con color. */
  icono?: LucideIcon;
  accessibilityLabel?: string;
  children: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? children}
      className={cn(badgeVariants({ variant }), className)}
    >
      {Icono !== undefined && <Icono size={15} strokeWidth={2.25} color={COLOR_ICONO[variant ?? 'default']} />}
      <Text className={badgeTextVariants({ variant })}>{children}</Text>
    </View>
  );
}
