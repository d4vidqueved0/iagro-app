/**
 * Campo de fecha táctil (CLAUDE.md §5.9): se ve como `Input`, NO abre el teclado y al tocarlo
 * abre el selector nativo. Muestra `DD/MM/YYYY` y entrega ISO `YYYY-MM-DD` (o null).
 *
 * Android: `DateTimePickerAndroid.open` es imperativo y no deja ningún componente montado
 * (menos memoria). iOS: el selector se monta solo mientras está abierto.
 */
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Calendar } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { Button } from '@/components/ui/button';
import { CLASES_CAMPO } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fechaLocalAIso, formatearDDMMYYYY, isoAFechaLocal } from '@/lib/fecha';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export interface DatePickerFieldProps {
  label: string;
  /** ISO `YYYY-MM-DD`, o null si no hay fecha. */
  value: string | null;
  onChange: (iso: string | null) => void;
  error?: string;
  placeholder?: string;
  /** Muestra «Quitar fecha» cuando hay valor. */
  opcional?: boolean;
  minimumDate?: Date;
  /** P. ej. `new Date()` para fechas que no pueden ser futuras. */
  maximumDate?: Date;
  disabled?: boolean;
  className?: string;
}

export function DatePickerField({
  label,
  value,
  onChange,
  error,
  placeholder = 'Elegir fecha',
  opcional = false,
  minimumDate,
  maximumDate,
  disabled = false,
  className,
}: DatePickerFieldProps) {
  const [abiertoIos, setAbiertoIos] = useState(false);
  const texto = formatearDDMMYYYY(value);
  const inicial = isoAFechaLocal(value) ?? maximumDate ?? new Date();

  const alElegir = (evento: DateTimePickerEvent, fecha?: Date): void => {
    if (Platform.OS === 'ios') setAbiertoIos(false);
    if (evento.type === 'set' && fecha !== undefined) onChange(fechaLocalAIso(fecha));
  };

  const abrir = (): void => {
    if (disabled) return;
    if (Platform.OS === 'android') {
      // El diálogo sigue el tema claro de la app (`userInterfaceStyle: 'light'`, UI-3); los
      // botones van en el verde primario y en español.
      DateTimePickerAndroid.open({
        value: inicial,
        mode: 'date',
        minimumDate,
        maximumDate,
        onChange: alElegir,
        positiveButton: { label: 'Aceptar', textColor: paleta.primary },
        negativeButton: { label: 'Cancelar', textColor: paleta.mutedForeground },
      });
    } else {
      setAbiertoIos(true);
    }
  };

  return (
    <View className={cn('gap-1.5', className)}>
      <Label>{label}</Label>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${texto === '' ? 'sin fecha' : texto}`}
        accessibilityHint="Abre el calendario"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={abrir}
        className={cn(
          CLASES_CAMPO,
          'flex-row items-center justify-between active:opacity-80',
          error !== undefined && 'border-destructive',
          disabled && 'bg-muted opacity-70',
        )}
      >
        <Text className={cn('text-base', texto === '' ? 'text-muted-foreground' : 'text-foreground')}>
          {texto === '' ? placeholder : texto}
        </Text>
        <Calendar size={22} color={paleta.primary} />
      </Pressable>
      {opcional && value !== null && !disabled && (
        <Button variant="ghost" className="self-start px-0" onPress={() => onChange(null)}>
          Quitar fecha
        </Button>
      )}
      {error !== undefined && <Text className="text-sm text-destructive">{error}</Text>}
      {Platform.OS === 'ios' && abiertoIos && (
        <DateTimePicker
          value={inicial}
          mode="date"
          display="inline"
          themeVariant="light"
          accentColor={paleta.primary}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={alElegir}
        />
      )}
    </View>
  );
}
