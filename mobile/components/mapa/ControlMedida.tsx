/**
 * Medida editable con botones −/+ (pensado para usarse con guantes en terreno): se puede
 * escribir el valor o ajustarlo de a `paso`. El valor se confirma al salir del campo.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CampoTextoBase as TextInput, TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

interface ControlMedidaProps {
  etiqueta: string;
  valor: number;
  unidad: string;
  paso: number;
  onCambiar: (valor: number) => void;
}

/** Sin separador de miles: así «12.5» y «12,5» se leen igual, sea cual sea el teclado. */
const formatear = (n: number) => n.toLocaleString('es-CL', { maximumFractionDigits: 1, useGrouping: false });

export function ControlMedida({ etiqueta, valor, unidad, paso, onCambiar }: ControlMedidaProps) {
  // Texto propio solo mientras se escribe; si no, se muestra el valor vigente.
  const [borrador, setBorrador] = useState<string | null>(null);

  const confirmar = (): void => {
    if (borrador === null) return;
    const n = Number(borrador.trim().replace(',', '.'));
    if (Number.isFinite(n) && n > 0) onCambiar(n);
    setBorrador(null);
  };

  return (
    <View className="flex-row items-center gap-2">
      <Text className="min-w-14 text-sm font-semibold text-titulo">{etiqueta}</Text>
      <BotonPaso texto="−" etiqueta={`Restar ${formatear(paso)} ${unidad} a ${etiqueta}`} onPress={() => onCambiar(valor - paso)} />
      <View className="min-h-12 flex-1 flex-row items-center rounded-lg border border-input bg-card px-2.5">
        {/* Medida numérica (no una fecha): aquí sí corresponde un campo de texto. */}
        <TextInput
          className="flex-1 py-1 text-right text-lg text-foreground"
          placeholderTextColor={paleta.mutedForeground}
          value={borrador ?? formatear(valor)}
          onChangeText={setBorrador}
          onEndEditing={confirmar}
          onSubmitEditing={confirmar}
          keyboardType="decimal-pad"
          selectTextOnFocus
          accessibilityLabel={`${etiqueta} en ${unidad}`}
        />
        <Text className="ml-1.5 text-sm leading-5 text-cuerpo">{unidad}</Text>
      </View>
      <BotonPaso texto="+" etiqueta={`Sumar ${formatear(paso)} ${unidad} a ${etiqueta}`} onPress={() => onCambiar(valor + paso)} />
    </View>
  );
}

export function BotonPaso({ texto, etiqueta, onPress, activo = false }: { texto: string; etiqueta: string; onPress: () => void; activo?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: activo }}
      onPress={onPress}
      // Sin `style` como función: NativeWind (css-interop) la descarta. Presionado → clase `active:`.
      className={cn(
        'min-h-12 min-w-12 items-center justify-center rounded-lg border border-primary bg-card px-2 active:opacity-60',
        activo && 'bg-primary',
      )}
    >
      <Text className={cn('text-base font-semibold text-primary', activo && 'text-primary-foreground')}>{texto}</Text>
    </Pressable>
  );
}
