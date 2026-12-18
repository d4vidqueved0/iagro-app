import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { SkeletonPantallaDetalle } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { DatabaseKeyMismatchError, SqlCipherUnavailableError } from '@/db/database';
import { paleta } from '@/lib/paleta';

/**
 * Pantallas de arranque: se dibujan fuera de cualquier Stack (sin header), así que reservan las
 * áreas seguras por su cuenta (barra de estado, cámara frontal y barra de gestos).
 */
export function LoadingScreen({ message = 'Cargando…' }: { message?: string }) {
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View accessible accessibilityLabel={message} className="flex-1 items-center justify-center gap-4 p-6">
        <ActivityIndicator size="large" color={paleta.primary} />
        <Text variant="cuerpo" className="text-center">
          {message}
        </Text>
      </View>
    </SafeAreaView>
  );
}

interface DatabaseErrorScreenProps {
  error: Error;
  onRetry: () => void;
  onReset: () => void;
}

/** Bloquea la app si la base cifrada no se puede abrir (CLAUDE.md §5.1). */
export function DatabaseErrorScreen({ error, onRetry, onReset }: DatabaseErrorScreenProps) {
  const cipherMissing = error instanceof SqlCipherUnavailableError;
  const keyMismatch = error instanceof DatabaseKeyMismatchError;
  return (
    <SafeAreaView className="flex-1 bg-background">
      <View accessibilityRole="alert" className="flex-1 justify-center gap-4 p-6">
        <Text variant="titulo" className="text-center text-destructive">
          {cipherMissing ? 'Base cifrada no disponible' : 'No se pudo abrir la base local'}
        </Text>
        <Text variant="cuerpo" className="text-center">
          {cipherMissing
            ? 'Esta versión de la app no incluye el cifrado de datos. Instala la versión oficial para seguir trabajando.'
            : 'Tus registros siguen en el teléfono. Reintenta; si el problema continúa, reinicia la app.'}
        </Text>
        <Text variant="meta" className="text-center">
          Detalle técnico: {error.message}
        </Text>
        {!cipherMissing && <Button onPress={onRetry}>Reintentar</Button>}
        {keyMismatch && (
          <>
            <Text variant="meta" className="text-center">
              Restablecer elimina los datos locales no sincronizados de este dispositivo.
            </Text>
            <Button variant="destructive-outline" onPress={onReset}>
              Restablecer base local
            </Button>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

/**
 * Marcador mientras carga una consulta local: reserva la forma de la pantalla de detalle para
 * evitar el salto de contenido (antes era un fondo en blanco).
 */
export function PantallaVacia() {
  return <SkeletonPantallaDetalle />;
}
