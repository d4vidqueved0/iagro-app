/**
 * Selección cerrada (skill agritech-ui-design: nunca `TextInput` para catálogos o listas
 * cerradas). Se abre como lista modal centrada sobre el `Dialog` de components/ui
 * (@rn-primitives/dialog): sin teclado, sin animaciones (RAM en equipos de 4 GB) y sin depender
 * de medir la posición del disparador. Opciones de 48 px; se dibuja en el `<PortalHost />`.
 */
import { Check, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export interface OpcionSelect {
  value: string;
  label: string;
}

export interface SelectProps {
  label: string;
  opciones: readonly OpcionSelect[];
  /** Valor seleccionado, o null si no hay. */
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  testID?: string;
}

export function Select({
  label,
  opciones,
  value,
  onChange,
  placeholder = 'Seleccionar…',
  error,
  disabled = false,
  testID,
}: SelectProps) {
  const [abierto, setAbierto] = useState(false);
  const actual = opciones.find((o) => o.value === value);
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-titulo">{label}</Text>
      <Pressable
        testID={testID}
        accessibilityRole="combobox"
        accessibilityLabel={`${label}: ${actual?.label ?? 'sin seleccionar'}`}
        accessibilityState={{ disabled, expanded: abierto }}
        disabled={disabled}
        onPress={() => setAbierto(true)}
        className={cn(
          'min-h-12 flex-row items-center justify-between gap-2 rounded-lg border bg-card px-3 active:opacity-80',
          error ? 'border-destructive' : 'border-input',
          disabled && 'opacity-50',
        )}
      >
        <Text className={cn('flex-1 text-base', actual ? 'text-titulo' : 'text-meta')}>
          {actual?.label ?? placeholder}
        </Text>
        <ChevronDown size={20} color={paleta.mutedForeground} />
      </Pressable>
      {error ? <Text className="text-sm text-destructive">{error}</Text> : null}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[80%] px-0 pb-2">
          <DialogHeader className="px-5">
            <DialogTitle>{label}</DialogTitle>
          </DialogHeader>
          <ScrollView accessibilityRole="list">
            {opciones.map((o) => {
              const elegida = o.value === value;
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: elegida }}
                  onPress={() => {
                    onChange(o.value);
                    setAbierto(false);
                  }}
                  className={cn('min-h-12 flex-row items-center gap-3 px-5 active:bg-muted', elegida && 'bg-muted')}
                >
                  <View className="w-5">{elegida && <Check size={20} color={paleta.primary} />}</View>
                  <Text className="flex-1 text-base text-titulo">{o.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </DialogContent>
      </Dialog>
    </View>
  );
}
