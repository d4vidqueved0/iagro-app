import { View } from 'react-native';

import { Label } from '@/components/ui/label';
import { RadioOption } from '@/components/ui/radio-option';
import { formatearHectareas } from '@/services/geo/poligono';
import type { SubparcelaLocal } from '@/types/local';

interface SubparcelaSelectorProps {
  subparcelas: readonly SubparcelaLocal[];
  value: string | null;
  onChange: (id: string | null) => void;
  /** Subparcela que contiene la ubicación GPS de la observación, si se calculó. */
  sugeridaId?: string | null;
}

export function SubparcelaSelector({ subparcelas, value, onChange, sugeridaId = null }: SubparcelaSelectorProps) {
  const opciones = [
    { id: null as string | null, texto: 'Sin subparcela' },
    ...subparcelas.map((s) => ({
      id: s.id as string | null,
      texto: `${s.nombre} · ${formatearHectareas(s.area_hectareas)}${s.id === sugeridaId ? ' · según GPS' : ''}`,
    })),
  ];
  return (
    <View className="gap-2" accessibilityRole="radiogroup">
      <Label>Subparcela</Label>
      {opciones.map((o) => (
        <RadioOption key={o.id ?? 'ninguna'} seleccionada={o.id === value} onPress={() => onChange(o.id)}>
          {o.texto}
        </RadioOption>
      ))}
    </View>
  );
}
