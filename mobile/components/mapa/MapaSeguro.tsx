/**
 * Envoltorio obligatorio de todo mapa (CLAUDE.md §5.7). Monta el mapa solo si la pantalla
 * tiene el foco y el ciclo de vida no está en pausa (cámara abierta). El Stack de Expo Router
 * mantiene montadas las pantallas anteriores: sin esto, el contexto GL seguiría vivo debajo.
 *
 * También muestra la atribución obligatoria de la cartografía base (OpenFreeMap / OpenStreetMap).
 */
import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { useCicloMapa } from '@/hooks/useCicloMapa';
import { ATRIBUCION_MAPA } from '@/services/geo/estiloBase';
import { cn } from '@/lib/utils';

interface MapaSeguroProps {
  children: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function MapaSeguro({ children, className, style }: MapaSeguroProps) {
  const enfocada = useIsFocused();
  const { pausado } = useCicloMapa();
  const activo = enfocada && !pausado;
  return (
    <View className={cn('overflow-hidden rounded-lg border border-border bg-fondo-mapa', className)} style={style}>
      {activo ? (
        <>
          {children}
          <View pointerEvents="none" className="absolute bottom-0 left-0 rounded-tr-md bg-white/80 px-1.5 py-0.5">
            <Text className="text-xs text-muted-foreground">{ATRIBUCION_MAPA}</Text>
          </View>
        </>
      ) : (
        <View className="flex-1 items-center justify-center" accessibilityLabel="Mapa en pausa">
          <Text className="text-xs font-medium text-meta">Mapa en pausa para liberar memoria</Text>
        </View>
      )}
    </View>
  );
}
