import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/AuthForm';
import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { PROPS_SIN_AUTOFILL } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { validarCredenciales } from '@/services/authErrors';
import { MAX_NOMBRE, NOTA_PRIVACIDAD_CONTACTO, validarNombre, validarTelefono } from '@/services/perfil';

export default function RegistroScreen() {
  const { signUp } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [errores, setErrores] = useState<{ nombre?: string; telefono?: string }>({});

  const handleSubmit = async (email: string, password: string): Promise<string | null> => {
    const n = validarNombre(nombre);
    const t = validarTelefono(telefono);
    setErrores({ nombre: n.ok ? undefined : n.mensaje, telefono: t.ok ? undefined : t.mensaje });
    if (!n.ok || !t.ok) return 'Revisa tu nombre y teléfono.';

    const invalido = validarCredenciales(email, password);
    if (invalido !== null) return invalido;

    const result = await signUp(email, password, { nombre_visible: n.valor, telefono: t.valor });
    if (!result.ok) return result.message;
    if (result.needsConfirmation === true) {
      toast.exito('Revisa tu correo: te enviamos un enlace para confirmar la cuenta.');
      router.back();
    }
    // Con sesión activa, el guardia de navegación lleva automáticamente a la app.
    return null;
  };

  return (
    <AuthForm
      title="Crear cuenta"
      subtitle="Tus registros en IAgro se guardan cifrados en el teléfono y se envían cuando hay conexión."
      submitLabel="Registrarme"
      loadingLabel="Creando cuenta…"
      modo="registro"
      onSubmit={handleSubmit}
      camposExtra={
        <>
          <FormField
            label="Nombre completo"
            value={nombre}
            onChangeText={(v) => {
              setNombre(v);
              setErrores((e) => ({ ...e, nombre: undefined }));
            }}
            autoCapitalize="words"
            maxLength={MAX_NOMBRE}
            {...PROPS_SIN_AUTOFILL}
            placeholder="Ej.: Juan Pérez"
            error={errores.nombre}
          />
          <FormField
            label="Teléfono de contacto (opcional)"
            value={telefono}
            onChangeText={(v) => {
              setTelefono(v);
              setErrores((e) => ({ ...e, telefono: undefined }));
            }}
            keyboardType="phone-pad"
            maxLength={20}
            {...PROPS_SIN_AUTOFILL}
            placeholder="+56 9 1234 5678"
            error={errores.telefono}
          />
        </>
      }
      nota={<Text variant="meta">{NOTA_PRIVACIDAD_CONTACTO}</Text>}
      footer={
        <Button variant="ghost" accessibilityRole="link" onPress={() => router.back()}>
          ¿Ya tienes cuenta? Inicia sesión
        </Button>
      }
    />
  );
}
