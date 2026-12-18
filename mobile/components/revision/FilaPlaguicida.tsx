/**
 * Fila compacta de un producto del catálogo SAG para elegirlo al prescribir (paso 1). Muestra
 * lo necesario para decidir; la ficha completa (`DatosPlaguicida`) aparece en el paso 2.
 */
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { plural } from '@/lib/plural';
import type { PlaguicidaSag } from '@/types/fase8';

export function FilaPlaguicida({ producto: p, onPress }: { producto: PlaguicidaSag; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.nombre_comercial}. ${p.ingrediente_activo}. Registro SAG ${p.numero_registro_sag}`}
      accessibilityHint="Elige este producto y pasa a la dosis"
      onPress={onPress}
      testID="fila-plaguicida"
      className="min-h-14 flex-row items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 active:bg-muted"
    >
      <View className="flex-1 gap-0.5">
        <Text variant="tarjeta">{p.nombre_comercial}</Text>
        <Text variant="cuerpo">
          {p.ingrediente_activo} · Reg. SAG {p.numero_registro_sag}
        </Text>
        <Text variant="meta">
          Dosis: {p.dosis_etiqueta} · Carencia: {plural(p.periodo_carencia_dias, 'día')}
        </Text>
      </View>
      <ChevronRight size={20} color={paleta.meta} />
    </Pressable>
  );
}
