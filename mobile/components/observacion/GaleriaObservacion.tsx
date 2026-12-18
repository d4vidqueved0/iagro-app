/**
 * Fotos de una observación (UX Etapa C). Las fotos que aún no están en el teléfono (predios
 * asignados: llegan de a una al abrir la observación) reservan su lugar con un marcador, en vez
 * de aparecer de golpe y mover el resto de la pantalla.
 */
import { ImageDown } from 'lucide-react-native';
import { View } from 'react-native';

import { FotoCifradaImage } from '@/components/FotoCifradaImage';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import type { FotografiaLocal } from '@/types/local';

export function GaleriaObservacion({ fotos, online }: { fotos: readonly FotografiaLocal[]; online: boolean }) {
  if (fotos.length === 0) {
    return <Text variant="cuerpo">Esta observación no tiene fotos.</Text>;
  }
  return (
    <View className="flex-row flex-wrap gap-2">
      {fotos.map((f, i) => (
        <View key={f.id} className="w-[48.5%]">
          {f.local_path !== null ? (
            <FotoCifradaImage
              localPath={f.local_path}
              etiqueta={`Foto ${i + 1} de la observación`}
              className="aspect-[4/3] w-full rounded-xl"
            />
          ) : online ? (
            <View accessible accessibilityLabel={`Foto ${i + 1}: descargando`} className="aspect-[4/3] w-full overflow-hidden rounded-xl">
              <Skeleton className="h-full w-full rounded-none" />
              <View className="absolute inset-0 items-center justify-center">
                <Text variant="meta">Descargando…</Text>
              </View>
            </View>
          ) : (
            <View
              accessible
              accessibilityLabel={`Foto ${i + 1}: se descargará con conexión`}
              className="aspect-[4/3] w-full items-center justify-center gap-1 rounded-xl border border-dashed border-input bg-muted px-2"
            >
              <ImageDown size={22} color={paleta.meta} />
              <Text variant="meta" className="text-center">
                Se descargará con conexión
              </Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
