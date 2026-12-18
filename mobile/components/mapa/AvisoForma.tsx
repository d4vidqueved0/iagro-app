/** Mensaje de validación de una forma en el mapa, con ícono (no depende solo del color). */
import { TriangleExclamationPoint } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { TextoBase as RNText } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';

export function AvisoForma({ tono, children }: { tono: 'error' | 'aviso'; children: ReactNode }) {
  const error = tono === 'error';
  return (
    <View className={error ? 'flex-row gap-2 rounded-lg bg-destructive-soft p-3' : 'flex-row gap-2 rounded-lg bg-warning-soft p-3'}>
      <TriangleExclamationPoint size={18} color={error ? paleta.destructive : paleta.warningStrong} />
      <RNText className={error ? 'flex-1 text-sm leading-5 text-destructive' : 'flex-1 text-sm leading-5 text-warning-strong'}>
        {children}
      </RNText>
    </View>
  );
}
