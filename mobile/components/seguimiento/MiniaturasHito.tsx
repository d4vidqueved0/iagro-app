/**
 * Fotos de un hito de la línea de tiempo (diagnóstico o control): todas, en una tira horizontal
 * de miniaturas. Se descifran solo en memoria (`FotoCifradaImage`, control 2); las que aún no
 * están en el teléfono (predios asignados) reservan su lugar con un marcador.
 */
import { ImageDown } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { FotoCifradaImage } from '@/components/FotoCifradaImage';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';
import type { FotografiaLocal } from '@/types/local';

const CUADRO = 'h-20 w-20 rounded-lg';

export function MiniaturasHito({ fotos, online }: { fotos: readonly FotografiaLocal[]; online: boolean }) {
  if (fotos.length === 0) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2"
      testID="miniaturas-hito"
      accessibilityLabel={`${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}`}
    >
      {fotos.map((f, i) =>
        f.local_path !== null ? (
          <FotoCifradaImage key={f.id} localPath={f.local_path} etiqueta={`Foto ${i + 1}`} className={CUADRO} />
        ) : (
          <View
            key={f.id}
            accessible
            accessibilityLabel={`Foto ${i + 1}: ${online ? 'descargando' : 'se descargará con conexión'}`}
            className={cn(CUADRO, 'items-center justify-center gap-1 border border-dashed border-input bg-muted px-1')}
          >
            <ImageDown size={18} color={paleta.meta} />
            <Text variant="meta" className="text-center text-[11px] leading-tight">
              {online ? 'Descargando…' : 'Sin conexión'}
            </Text>
          </View>
        ),
      )}
    </ScrollView>
  );
}
