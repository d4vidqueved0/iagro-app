import { Stack } from 'expo-router';

import { useContentStyle } from '@/hooks/useContentStyle';
import { OPCIONES_HEADER } from '@/lib/opcionesHeader';

export const unstable_settings = { initialRouteName: 'login' };

export default function AuthLayout() {
  const contentStyle = useContentStyle();
  return (
    <Stack screenOptions={{ ...OPCIONES_HEADER, contentStyle }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      {/* UX Etapa C: el título va dentro del formulario (antes se repetía en el header). */}
      <Stack.Screen name="login" options={{ title: 'Iniciar sesión', headerShown: false }} />
      <Stack.Screen name="registro" options={{ title: 'Crear cuenta', headerShown: false }} />
      <Stack.Screen name="recuperar" options={{ title: 'Recuperar contraseña', headerShown: false }} />
    </Stack>
  );
}
