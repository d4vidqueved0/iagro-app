/**
 * Banner superior de `hooks/useToast` (UX Etapa A): bajo la barra de estado, borde y fondo
 * suaves (sin sombras ni desenfoque), ícono + texto y cierre al tocarlo. La entrada es un
 * fundido corto de Reanimated; con «Reducir movimiento» aparece sin animación.
 */
import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint, X, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextoBase as Text } from '@/components/ui/texto-base';
import type { TipoToast, Toast } from '@/hooks/useToast';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

const ESTILO: Record<TipoToast, { icono: LucideIcon; color: string; caja: string; texto: string }> = {
  exito: { icono: CircleCheck, color: paleta.success, caja: 'border-success bg-success-soft', texto: 'text-titulo' },
  info: { icono: Info, color: paleta.primary, caja: 'border-primary bg-primary-soft', texto: 'text-titulo' },
  aviso: { icono: TriangleExclamationPoint, color: paleta.warningStrong, caja: 'border-warning bg-warning-soft', texto: 'text-titulo' },
  error: {
    icono: CircleExclamationPoint,
    color: paleta.destructive,
    caja: 'border-destructive bg-destructive-soft',
    texto: 'text-titulo',
  },
};

export function ToastBanner({ toast, onCerrar }: { toast: Toast; onCerrar: () => void }) {
  const { top } = useSafeAreaInsets();
  const reducir = useReducedMotion();
  const estilo = ESTILO[toast.tipo];
  const Icono = estilo.icono;
  return (
    <Animated.View
      entering={reducir ? undefined : FadeInUp.duration(180)}
      exiting={reducir ? undefined : FadeOutUp.duration(150)}
      pointerEvents="box-none"
      className="absolute left-0 right-0 px-4"
      style={{ top: top + 8 }}
    >
      <Pressable
        testID="toast"
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={toast.mensaje}
        accessibilityHint="Toca para cerrar"
        onPress={onCerrar}
        className={cn('min-h-12 flex-row items-center gap-3 rounded-2xl border px-4 py-3 active:opacity-80', estilo.caja)}
      >
        <Icono size={22} color={estilo.color} />
        <Text className={cn('flex-1 text-sm font-medium leading-5', estilo.texto)}>{toast.mensaje}</Text>
        <View className="h-8 w-8 items-center justify-center">
          <X size={18} color={paleta.mutedForeground} />
        </View>
      </Pressable>
    </Animated.View>
  );
}
