import type { ReactNode } from 'react';
import { View, type TextInputProps } from 'react-native';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MensajeError } from '@/components/ui/mensaje-error';

interface FormFieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string | undefined;
  /** Acción dentro del borde derecho del campo (ver `Input`). */
  rightElement?: ReactNode;
}

/** Campo de texto con etiqueta y error. No usar para fechas: `DatePickerField` (CLAUDE.md §5.9). */
export function FormField({ label, error, ...inputProps }: FormFieldProps) {
  return (
    <View className="gap-1.5">
      <Label>{label}</Label>
      <Input accessibilityLabel={label} invalido={error !== undefined} {...inputProps} />
      <MensajeError variante="campo">{error}</MensajeError>
    </View>
  );
}
