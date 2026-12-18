import { X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { FotoCifradaImage } from '@/components/FotoCifradaImage';
import { paleta } from '@/lib/paleta';

interface PhotoThumbnailsProps {
  fotos: readonly { id: string; localPath: string }[];
  /** Si se entrega, cada miniatura muestra un botón para quitarla. */
  onQuitar?: (id: string) => void;
}

/** Miniaturas en dos columnas; «Quitar» es un botón de ícono de 48 px sobre la foto. */
export function PhotoThumbnails({ fotos, onQuitar }: PhotoThumbnailsProps) {
  if (fotos.length === 0) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {fotos.map((f, i) => (
        <View key={f.id} className="w-[48.5%]">
          <FotoCifradaImage
            localPath={f.localPath}
            etiqueta={`Foto ${i + 1} de la observación`}
            className="aspect-[4/3] w-full rounded-xl"
          />
          {onQuitar !== undefined && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Quitar foto ${i + 1}`}
              onPress={() => onQuitar(f.id)}
              className="absolute right-0 top-0 h-12 w-12 items-center justify-center active:opacity-70"
            >
              <View className="h-8 w-8 items-center justify-center rounded-full border border-border bg-card">
                <X size={18} color={paleta.destructive} />
              </View>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}
