/**
 * Barra de seguridad de la contraseña: 4 segmentos que se encienden según los criterios
 * cumplidos (`lib/seguridadContrasena.ts`), la etiqueta del nivel a la derecha y una línea de
 * ayuda con lo que falta. Sin contraseña no dibuja nada.
 */
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { CRITERIOS_CONTRASENA, evaluarSeguridad, type NivelSeguridad } from '@/lib/seguridadContrasena';
import { cn } from '@/lib/utils';

const FONDO_NIVEL: Record<NivelSeguridad, string> = {
  debil: 'bg-destructive',
  regular: 'bg-warning',
  buena: 'bg-success',
  fuerte: 'bg-success',
};

/** El ámbar #D97706 no alcanza contraste como texto: la etiqueta usa `warning-strong`. */
const TEXTO_NIVEL: Record<NivelSeguridad, string> = {
  debil: 'text-destructive',
  regular: 'text-warning-strong',
  buena: 'text-success',
  fuerte: 'text-success',
};

export function PasswordStrengthBar({ password, className }: { password: string; className?: string }) {
  if (password === '') return null;
  const { cumplidos, nivel, etiqueta, pendiente } = evaluarSeguridad(password);
  // Con 0 criterios se enciende igual el primer segmento: «Débil» debe verse.
  const encendidos = Math.max(cumplidos, 1);
  return (
    <View
      accessible
      accessibilityLabel={`Seguridad de la contraseña: ${etiqueta}${pendiente === null ? '' : `. ${pendiente}`}`}
      className={cn('gap-1.5', className)}
    >
      <View className="flex-row items-center gap-3">
        <View className="flex-1 flex-row gap-1.5">
          {CRITERIOS_CONTRASENA.map((criterio, i) => (
            <View
              key={criterio.falta}
              testID={i < encendidos ? 'segmento-encendido' : 'segmento-apagado'}
              className={cn('h-1.5 flex-1 rounded-full', i < encendidos ? FONDO_NIVEL[nivel] : 'bg-border')}
            />
          ))}
        </View>
        <Text className={cn('text-sm font-semibold', TEXTO_NIVEL[nivel])}>{etiqueta}</Text>
      </View>
      {pendiente !== null ? <Text className="text-sm text-meta">{pendiente}</Text> : null}
    </View>
  );
}
