/**
 * Leyenda del mapa 3D. El estado deriva de predicciones de IA: lleva el aviso orientativo
 * (CLAUDE.md §1) integrado como pie discreto, no como banner (skill §4).
 * `compacta`: franja de dos columnas sin tarjeta, pensada para ir justo debajo del mapa y que
 * los colores se entiendan sin hacer scroll. El límite del predio (borde punteado) no tiene estado.
 */
import { Info } from 'lucide-react-native';
import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { ORDEN_ESTADOS, VISUAL_ESTADO } from '@/services/geo/estadoSubparcela';
import { AVISO_ORIENTATIVO_BREVE } from '@/types/inferencia';

/** El límite del predio es neutro: solo las subparcelas muestran el estado del cultivo. */
function ItemLimite({ className }: { className?: string }) {
  return (
    <View className={className ?? 'flex-row items-center gap-2'} accessible accessibilityLabel="Límite del predio, sin estado">
      <View className="h-3.5 w-3.5 rounded border-2 border-dashed border-foreground" />
      <Text variant="meta" className="shrink">
        Límite del predio (sin estado)
      </Text>
    </View>
  );
}

/** Pie del aviso orientativo: una línea con ícono, sin fondo amarillo. */
function NotaOrientativa() {
  return (
    <View
      testID="aviso-leyenda"
      accessible
      accessibilityLabel={`Aviso: ${AVISO_ORIENTATIVO_BREVE}`}
      className="flex-row items-start gap-1.5"
    >
      <View className="pt-0.5">
        <Info size={14} color={paleta.meta} />
      </View>
      <Text variant="meta" className="flex-1">
        {AVISO_ORIENTATIVO_BREVE}
      </Text>
    </View>
  );
}

export function LeyendaEstado({ aviso = true, compacta = false }: { aviso?: boolean; compacta?: boolean }) {
  if (compacta) {
    return (
      <View testID="leyenda-compacta" className="gap-2">
        <View className="flex-row flex-wrap gap-y-1.5">
          {ORDEN_ESTADOS.map((t) => {
            const v = VISUAL_ESTADO[t];
            return (
              <View key={t} className="w-1/2 flex-row items-center gap-2 pr-2" accessible accessibilityLabel={v.etiqueta}>
                {/* Color dinámico del estado: no expresable como clase. */}
                <View className="h-3.5 w-3.5 rounded" style={{ backgroundColor: v.color }} />
                <Text variant="meta" className="shrink">
                  {v.etiqueta}
                </Text>
              </View>
            );
          })}
          <ItemLimite className="w-1/2 flex-row items-center gap-2 pr-2" />
        </View>
        {aviso && <NotaOrientativa />}
      </View>
    );
  }
  const max = Math.max(...ORDEN_ESTADOS.map((t) => VISUAL_ESTADO[t].altura));
  return (
    <Card className="gap-3">
      <View className="gap-0.5">
        <Text variant="tarjeta">Leyenda</Text>
        <Text variant="meta">Altura y color según la última observación de cada subparcela</Text>
      </View>
      {ORDEN_ESTADOS.map((t) => {
        const v = VISUAL_ESTADO[t];
        return (
          <View key={t} className="flex-row items-end gap-2.5" accessible accessibilityLabel={v.etiqueta}>
            <View className="h-7 w-[18px] justify-end">
              {/* Alto y color dinámicos (dependen del estado): no expresables como clase. */}
              <View className="w-[18px] rounded" style={{ height: 6 + (v.altura / max) * 22, backgroundColor: v.color }} />
            </View>
            <Text variant="cuerpo" className="shrink">
              {v.etiqueta}
            </Text>
          </View>
        );
      })}
      <ItemLimite />
      {aviso && <NotaOrientativa />}
    </Card>
  );
}
