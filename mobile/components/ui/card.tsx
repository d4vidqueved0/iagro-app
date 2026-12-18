import { View, type TextProps, type ViewProps } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { cn } from '@/lib/utils';

type ConClase<T> = T & { className?: string };

export function Card({ className, ...props }: ConClase<ViewProps>) {
  return <View className={cn('rounded-2xl border border-border bg-card p-4', className)} {...props} />;
}

export function CardHeader({ className, ...props }: ConClase<ViewProps>) {
  return <View className={cn('gap-1 pb-3', className)} {...props} />;
}

export function CardTitle({ className, ...props }: ConClase<TextProps>) {
  return <Text accessibilityRole="header" className={cn('text-base font-semibold text-titulo', className)} {...props} />;
}

export function CardDescription({ className, ...props }: ConClase<TextProps>) {
  return <Text className={cn('text-sm leading-5 text-cuerpo', className)} {...props} />;
}

export function CardContent({ className, ...props }: ConClase<ViewProps>) {
  return <View className={cn('gap-3', className)} {...props} />;
}

export function CardFooter({ className, ...props }: ConClase<ViewProps>) {
  return <View className={cn('flex-row flex-wrap items-center gap-2 pt-3', className)} {...props} />;
}
