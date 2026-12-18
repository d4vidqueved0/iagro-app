/**
 * Cultivo de la observación en la captura (P2): subparcela · superficie · variedad de trigo, p. ej.
 * «Lote Principal · 2,00 ha · Trigo Kipa-INIA». Sin subparcela muestra solo la variedad elegida.
 */
import { Sprout } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { etiquetaVariedad } from '@/lib/variedadesTrigo';
import { formatearHectareas } from '@/services/geo/poligono';

interface TarjetaCultivoProps {
  subparcela: { nombre: string; area_hectareas: number } | null;
  variedad: string;
  /** Texto bajo la línea principal (p. ej. «Heredado del diagnóstico inicial»). */
  nota?: string;
}

export function textoCultivo(subparcela: TarjetaCultivoProps['subparcela'], variedad: string): string {
  const trigo = variedad.trim() === '' ? 'Variedad sin elegir' : `Trigo ${etiquetaVariedad(variedad)}`;
  if (subparcela === null) return `Sin subparcela · ${trigo}`;
  return `${subparcela.nombre} · ${formatearHectareas(subparcela.area_hectareas)} · ${trigo}`;
}

export function TarjetaCultivo({ subparcela, variedad, nota }: TarjetaCultivoProps) {
  return (
    <View
      className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3"
      accessibilityLabel={`Cultivo: ${textoCultivo(subparcela, variedad)}`}
    >
      <Sprout size={20} color={paleta.primary} />
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-titulo">{textoCultivo(subparcela, variedad)}</Text>
        {nota !== undefined ? <Text variant="meta">{nota}</Text> : null}
      </View>
    </View>
  );
}
