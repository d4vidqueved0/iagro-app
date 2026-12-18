import '../global.css';

import { PortalHost } from '@rn-primitives/portal';
import { Stack } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { PantallaCargaInicial } from '@/components/PantallaCargaInicial';
import { DatabaseErrorScreen } from '@/components/StatusScreens';
import { ConfirmProvider } from '@/components/ui/confirm-dialog';
import { AuthProvider, useAuth } from '@/hooks/useAuth';
import { DatabaseProvider, useDatabaseContext } from '@/hooks/useDatabase';
import { EscalaTextoProvider } from '@/hooks/useEscalaTexto';
import { ToastProvider } from '@/hooks/useToast';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      {/* Íconos oscuros sobre el fondo claro de la app: hora y batería siempre visibles. */}
      <StatusBar style="dark" />
      {/* Botones de la barra de navegación oscuros sobre el fondo claro (igual que la de estado). */}
      <NavigationBar style="dark" />
      {/* Tamaño de letra elegido en Cuenta: envuelve todo, también diálogos y avisos. */}
      <EscalaTextoProvider>
        <ToastProvider>
          {/* Confirmaciones modales (`useConfirm`) en lugar de `Alert.alert` (UI Etapa 1). */}
          <ConfirmProvider>
            <DatabaseProvider>
              <DatabaseGate />
            </DatabaseProvider>
            {/* Destino de los diálogos de components/ui (@rn-primitives/portal). */}
            <PortalHost />
          </ConfirmProvider>
        </ToastProvider>
      </EscalaTextoProvider>
    </SafeAreaProvider>
  );
}

/** La app no continúa sin la base SQLCipher verificada (`PRAGMA cipher_version;`). */
function DatabaseGate() {
  const { state, retry, reset } = useDatabaseContext();

  if (state.status === 'loading') {
    return <PantallaCargaInicial mensaje="Iniciando entorno seguro…" />;
  }
  if (state.status === 'error') {
    return (
      <DatabaseErrorScreen
        error={state.error}
        onRetry={retry}
        onReset={() => {
          reset().catch(() => undefined);
        }}
      />
    );
  }
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { isSignedIn, isLoading } = useAuth();

  if (isLoading) {
    return <PantallaCargaInicial mensaje="Sincronizando predios…" />;
  }
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
