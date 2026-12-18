import { ImageOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { Image } from '@/components/ui/image';
import { Skeleton } from '@/components/ui/skeleton';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';
import { leerComoDataUri } from '@/services/photoStorage';

/**
 * Muestra una foto cifrada descifrándola solo en memoria (data URI); el valor se libera
 * al desmontar, sin escribir el JPEG en claro a disco (`cachePolicy="memory"` en expo-image).
 */
export function FotoCifradaImage({
  localPath,
  className,
  etiqueta = 'Fotografía de la observación',
}: {
  localPath: string;
  className?: string;
  /** Descripción para TalkBack. */
  etiqueta?: string;
}) {
  // El resultado se asocia a su ruta: si cambia `localPath`, se muestra cargando sin reiniciar estado.
  const [resultado, setResultado] = useState<{ path: string; uri: string | null } | null>(null);

  useEffect(() => {
    let activo = true;
    leerComoDataUri(localPath)
      .then((value) => {
        if (activo) setResultado({ path: localPath, uri: value });
      })
      .catch(() => {
        if (activo) setResultado({ path: localPath, uri: null });
      });
    return () => {
      activo = false;
    };
  }, [localPath]);

  const actual = resultado?.path === localPath ? resultado : null;
  const uri = actual?.uri ?? null;
  const fallo = actual !== null && actual.uri === null;

  if (fallo) {
    return (
      <View accessible accessibilityLabel={`${etiqueta}: no se pudo abrir`} className={cn('items-center justify-center gap-1 bg-muted', className)}>
        <ImageOff size={22} color={paleta.mutedForeground} />
        <Text className="text-center text-xs font-medium text-meta">No se pudo abrir la foto</Text>
      </View>
    );
  }
  if (uri === null) {
    return (
      // Mismo tamaño que la foto: nada salta al terminar de descifrar.
      <View accessible accessibilityLabel={`${etiqueta}: cargando`} className={cn('overflow-hidden', className)}>
        <Skeleton className="h-full w-full rounded-none" />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      className={className}
      contentFit="cover"
      cachePolicy="memory"
      recyclingKey={localPath}
      transition={200}
      accessible
      accessibilityLabel={etiqueta}
      accessibilityIgnoresInvertColors
    />
  );
}
