import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { PROPS_SIN_AUTOFILL } from '@/components/ui/input';
import { PasswordStrengthBar } from '@/components/ui/password-strength';
import { paleta } from '@/lib/paleta';

interface CampoContrasenaProps {
  value: string;
  onChangeText: (valor: string) => void;
  label?: string;
  /** Muestra la barra de seguridad bajo el campo (registro y nueva contraseña). */
  mostrarSeguridad?: boolean;
  editable?: boolean;
}

/**
 * Contraseña con «mostrar/ocultar» dentro del borde derecho (48 × 48 px, skill §5) y sin
 * Autofill de Android (`PROPS_SIN_AUTOFILL`). Lo usan `AuthForm` y la recuperación.
 */
export function CampoContrasena({
  value,
  onChangeText,
  label = 'Contraseña',
  mostrarSeguridad = false,
  editable = true,
}: CampoContrasenaProps) {
  const [visible, setVisible] = useState(false);
  return (
    <View className="gap-2">
      <FormField
        label={label}
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        {...PROPS_SIN_AUTOFILL}
        rightElement={
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: visible }}
            accessibilityLabel="Mostrar contraseña"
            hitSlop={4}
            onPress={() => setVisible((v) => !v)}
            className="h-12 w-12 items-center justify-center rounded-lg active:bg-muted"
          >
            {visible ? <EyeOff size={22} color={paleta.primary} /> : <Eye size={22} color={paleta.primary} />}
          </Pressable>
        }
      />
      {mostrarSeguridad ? <PasswordStrengthBar password={value} /> : null}
    </View>
  );
}
