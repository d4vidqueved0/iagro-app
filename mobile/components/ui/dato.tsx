/**
 * Dato destacado (UX Etapa B): un número grande con su rótulo, para resúmenes (subparcelas por
 * estado, bandeja del agrónomo). El ícono acompaña al color: el estado no depende solo de él.
 */
import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export type TonoDato = 'neutro' | 'aviso' | 'exito' | 'peligro';

const COLOR: Record<TonoDato, string> = {
  neutro: paleta.mutedForeground,
  aviso: paleta.warningStrong,
  exito: paleta.success,
  peligro: paleta.destructive,
};

export function Dato({
  valor,
  rotulo,
  icono: Icono,
  tono = 'neutro',
  className,
}: {
  valor: number | string;
  rotulo: string;
  icono?: LucideIcon;
  tono?: TonoDato;
  className?: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={`${rotulo}: ${valor}`}
      className={cn('flex-1 gap-1 rounded-xl border border-border bg-background p-3', className)}
    >
      <View className="flex-row items-center gap-1.5">
        {Icono !== undefined && <Icono size={16} color={COLOR[tono]} />}
        <Text className="text-xl font-bold text-titulo">{String(valor)}</Text>
      </View>
      <Text variant="meta" numberOfLines={2}>
        {rotulo}
      </Text>
    </View>
  );
}
