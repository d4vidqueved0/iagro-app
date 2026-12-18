/**
 * Marcadores de carga (UX Etapa A): reservan el espacio del contenido para que nada salte al
 * llegar los datos de SQLite o de la API. Solo una opacidad animada en el hilo de UI
 * (Reanimated): sin degradados ni librerías extra, liviano para equipos de 4 GB. Con «Reducir
 * movimiento» activo quedan estáticos.
 */
import { useEffect } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { cn } from '@/lib/utils';

const DURACION_MS = 800;

export function Skeleton({ className }: { className?: string }) {
  const reducir = useReducedMotion();
  const opacidad = useSharedValue(1);

  useEffect(() => {
    if (reducir) return undefined;
    opacidad.value = withRepeat(withTiming(0.45, { duration: DURACION_MS }), -1, true);
    return () => cancelAnimation(opacidad);
  }, [reducir, opacidad]);

  const estilo = useAnimatedStyle(() => ({ opacity: opacidad.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="skeleton"
      className={cn('rounded-md bg-muted', className)}
      style={estilo}
    />
  );
}

/** Contenedor que TalkBack anuncia una sola vez como «Cargando…». */
export function SkeletonGrupo({ className, children, etiqueta = 'Cargando…', ...props }: ViewProps & { className?: string; etiqueta?: string }) {
  return (
    <View
      accessible
      accessibilityLabel={etiqueta}
      accessibilityState={{ busy: true }}
      className={cn('gap-4', className)}
      {...props}
    >
      {children}
    </View>
  );
}

/** Tarjeta típica: título, dos líneas de cuerpo y metadato. */
export function SkeletonTarjeta({ className }: { className?: string }) {
  return (
    <View className={cn('gap-3 rounded-2xl border border-border bg-card p-4', className)}>
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-3 w-1/3" />
    </View>
  );
}

export function SkeletonLista({ filas = 4, className }: { filas?: number; className?: string }) {
  return (
    <SkeletonGrupo className={cn('gap-3 px-4 py-4', className)}>
      {Array.from({ length: filas }, (_, i) => (
        <SkeletonTarjeta key={i} />
      ))}
    </SkeletonGrupo>
  );
}

/** Pantalla de detalle: encabezado, botón principal y dos tarjetas. */
export function SkeletonPantallaDetalle() {
  return (
    <SkeletonGrupo className="flex-1 bg-background p-4">
      <Skeleton className="h-7 w-3/5" />
      <Skeleton className="h-3 w-2/5" />
      <Skeleton className="h-14 w-full rounded-lg" />
      <SkeletonTarjeta />
      <SkeletonTarjeta />
    </SkeletonGrupo>
  );
}

/**
 * Formulario de captura: títulos de bloque, campos de 48 px con su etiqueta, la franja de fotos
 * y el botón fijo al pie, para que nada salte cuando llegan el predio y sus subparcelas.
 */
export function SkeletonFormulario({ campos = 3 }: { campos?: number }) {
  return (
    <SkeletonGrupo testID="skeleton-formulario" className="flex-1 bg-background p-4">
      <Skeleton className="h-5 w-1/4" />
      {Array.from({ length: campos }, (_, i) => (
        <View key={i} className="gap-2">
          <Skeleton className="h-3.5 w-2/5" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </View>
      ))}
      <Skeleton className="mt-2 h-5 w-1/3" />
      <View className="flex-row gap-2">
        <Skeleton className="aspect-[4/3] flex-1 rounded-xl" />
        <Skeleton className="aspect-[4/3] flex-1 rounded-xl" />
      </View>
      <Skeleton className="h-24 w-full rounded-lg" />
      <View className="flex-1" />
      <Skeleton className="h-14 w-full rounded-lg" />
    </SkeletonGrupo>
  );
}
