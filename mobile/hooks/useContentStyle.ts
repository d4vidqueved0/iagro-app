import { useMemo } from 'react';
import type { ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { paleta } from '@/lib/paleta';

/**
 * `contentStyle` de los Stack: reserva el alto de la barra de navegación del sistema.
 * Con edge-to-edge, sin esto los botones al pie de cada pantalla quedan bajo la barra de
 * 3 botones de Android y no reciben toques (QA fase 5, 2026-11-20).
 */
export function useContentStyle(): ViewStyle {
  const { bottom } = useSafeAreaInsets();
  return useMemo(() => ({ paddingBottom: bottom, backgroundColor: paleta.background }), [bottom]);
}
