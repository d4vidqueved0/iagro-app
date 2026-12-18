import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { AuthForm } from '@/components/AuthForm';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

export default function LoginScreen() {
  const { signIn, notice } = useAuth();
  const router = useRouter();

  const handleSubmit = async (email: string, password: string): Promise<string | null> => {
    if (email.trim() === '' || password === '') return 'Ingresa tu correo y contraseña.';
    const result = await signIn(email, password);
    return result.ok ? null : result.message;
  };

  return (
    <AuthForm
      title="Inicia sesión"
      subtitle="Registro fitosanitario de trigo en terreno"
      submitLabel="Ingresar"
      loadingLabel="Ingresando…"
      modo="login"
      onSubmit={handleSubmit}
      notice={notice}
      footer={
        <View className="gap-1">
          <Button variant="ghost" accessibilityRole="link" onPress={() => router.push('/recuperar')}>
            ¿Olvidaste tu contraseña?
          </Button>
          <Button variant="ghost" accessibilityRole="link" onPress={() => router.push('/registro')}>
            ¿No tienes cuenta? Crear una
          </Button>
        </View>
      }
    />
  );
}
