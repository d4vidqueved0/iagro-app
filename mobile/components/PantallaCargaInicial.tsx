import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { CLASES_MARCA, NOMBRE_APP } from '@/lib/marca';
import { paleta } from '@/lib/paleta';

/**
 * Arranque minimalista (IAgro): continúa el splash nativo sin imagen (#F8FAF9) con la marca
 * tipográfica, un indicador sutil y el estado en curso, mientras se abre la base SQLCipher
 * (`PRAGMA cipher_version;`) y se resuelve la sesión. Sin logo ni animaciones propias (RAM en
 * equipos de 4 GB).
 */
export function PantallaCargaInicial({ mensaje }: { mensaje: string }) {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center gap-8 p-6">
        <Text accessibilityRole="header" className={CLASES_MARCA}>
          {NOMBRE_APP}
        </Text>
        <View accessibilityLiveRegion="polite" accessible accessibilityLabel={mensaje} className="items-center gap-3">
          <ActivityIndicator size="small" color={paleta.primary} />
          <Text variant="cuerpo" className="text-center">
            {mensaje}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}
