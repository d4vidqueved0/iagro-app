import type { ReactNode } from 'react';
import { View, type TextInputProps } from 'react-native';

import { CampoTextoBase as TextInput } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export type InputProps = TextInputProps & {
  className?: string;
  /** Marca el borde en rojo; el mensaje se muestra fuera, junto al campo. */
  invalido?: boolean;
  /**
   * Acción dentro del borde derecho del campo (p. ej. mostrar u ocultar la contraseña). Se
   * reserva un área táctil de 48 × 48 px; el elemento debe ser tocable por sí mismo.
   */
  rightElement?: ReactNode;
};

/**
 * Campos de credenciales sin Autofill de Android: así no se abre la sesión de autocompletado que,
 * al dejar la pantalla tras iniciar sesión, dispara el diálogo «¿Guardar contraseña?» de Google.
 * Se complementa con el plugin `plugins/withSinAutofill.js` (toda la ventana).
 */
export const PROPS_SIN_AUTOFILL = {
  importantForAutofill: 'no',
  autoComplete: 'off',
  textContentType: 'none',
} as const satisfies Pick<TextInputProps, 'importantForAutofill' | 'autoComplete' | 'textContentType'>;

const CLASES_BASE = 'min-h-12 rounded-lg border border-input bg-card';

/**
 * Campo de texto de 48 px de alto. Para fechas usar `DatePickerField` (CLAUDE.md §5.9).
 * Reenvía al `TextInput` todas sus props nativas (`importantForAutofill`, `autoComplete`,
 * `textContentType`, `keyboardType`, `maxLength`…).
 */
export function Input({ className, invalido = false, editable = true, multiline, rightElement, ...props }: InputProps) {
  const estados = cn(invalido && 'border-destructive', !editable && 'bg-muted opacity-70');
  const campo = (
    <TextInput
      editable={editable}
      multiline={multiline}
      placeholderTextColor={paleta.mutedForeground}
      className={cn(
        'px-3 py-2 text-base text-titulo',
        rightElement === undefined ? cn(CLASES_BASE, multiline && 'min-h-24', estados, className) : 'min-h-12 flex-1',
      )}
      style={multiline ? { textAlignVertical: 'top' } : undefined}
      {...props}
    />
  );
  if (rightElement === undefined) return campo;
  // Con acción interna, el borde lo dibuja el contenedor y el campo ocupa el resto del ancho.
  return (
    <View className={cn(CLASES_BASE, 'flex-row items-center', estados, className)}>
      {campo}
      <View className="h-12 w-12 items-center justify-center">{rightElement}</View>
    </View>
  );
}

/** Mismas clases que `Input`, para controles táctiles que imitan un campo (p. ej. fechas). */
export const CLASES_CAMPO = 'min-h-12 rounded-lg border border-input bg-card px-3 py-2';
