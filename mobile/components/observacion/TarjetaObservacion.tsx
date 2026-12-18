/**
 * Tarjeta de observación para listados (UX Etapa C): predio y fecha como metadatos, notas como
 * cuerpo y las insignias de estado profesional y de envío (skill agritech-ui-design).
 *
 * P2 (bandeja del agrónomo): `cultivo` (subparcela · variedad) y `claseIa`, rotulada como
 * preliminar. Mejoras V3: `chips` extra (p. ej. «Dictamen nuevo», «Esperando hace 4 días»).
 * Sin banner: el aviso completo está en Cuenta → Avisos legales (CLAUDE.md §5.9).
 */
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { ETIQUETAS_CLASE, type ClaseModelo } from '@/types/inferencia';
import { formatearFechaHora } from '@/services/format';
import type { EstadoRevision } from '@/types/fase8';
import type { SyncStatus } from '@/types/local';

export interface ChipTarjeta {
  texto: string;
  variante: BadgeVariant;
  /** El estado nunca se comunica solo con color. */
  icono?: LucideIcon;
}

export function TarjetaObservacion({
  predio,
  fecha,
  notas,
  revision,
  sync,
  onPress,
  cultivo,
  claseIa,
  chips,
}: {
  predio: string;
  fecha: string;
  notas: string | null;
  revision: EstadoRevision;
  /** Estado de red (cola offline vs. sincronizado): obligatorio en toda tarjeta (CLAUDE.md §5.9). */
  sync: SyncStatus;
  onPress: () => void;
  /** Subparcela y variedad, p. ej. «Lote 1 · 2,00 ha · Trigo Kipa-INIA». */
  cultivo?: string | undefined;
  /** Clase de la última predicción (orientativa). */
  claseIa?: string | null | undefined;
  chips?: readonly ChipTarjeta[] | undefined;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Observación en ${predio}, ${formatearFechaHora(fecha)}. ${notas ?? 'Sin notas de campo'}${
        chips !== undefined && chips.length > 0 ? `. ${chips.map((c) => c.texto).join(', ')}` : ''
      }`}
      className="min-h-12 flex-row items-center gap-2 rounded-2xl border border-border bg-card p-4 active:bg-muted"
      onPress={onPress}
    >
      <View className="flex-1 gap-1.5">
        <View className="flex-row flex-wrap items-center gap-x-2">
          <Text variant="meta" className="font-semibold text-primary">
            {predio}
          </Text>
          <Text variant="meta">· {formatearFechaHora(fecha)}</Text>
        </View>
        {cultivo !== undefined && <Text variant="meta">{cultivo}</Text>}
        {claseIa != null && <Text variant="meta">{`IA preliminar: ${ETIQUETAS_CLASE[claseIa as ClaseModelo] ?? claseIa}`}</Text>}
        <Text variant="cuerpo" className="text-titulo" numberOfLines={2}>
          {notas ?? 'Sin notas de campo'}
        </Text>
        <View className="flex-row flex-wrap gap-2">
          <StatusBadge tipo="revision" estado={revision} />
          <StatusBadge tipo="sync" estado={sync} />
          {chips?.map((c) => (
            <Badge key={c.texto} variant={c.variante} icono={c.icono}>
              {c.texto}
            </Badge>
          ))}
        </View>
      </View>
      <ChevronRight size={20} color={paleta.meta} />
    </Pressable>
  );
}
