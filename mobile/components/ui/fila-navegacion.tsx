/**
 * Fila tocable que lleva a otra pantalla (UX Etapa B): ícono limpio de 22 px alineado con el
 * texto (skill §5: sin círculos pastel), título, detalle opcional y chevron. Objetivo táctil
 * ≥ 48 px y etiqueta accesible con título + detalle. `plana` quita borde y fondo propios, para
 * usarla dentro de `GrupoLista` o de una tarjeta.
 */
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export type TonoFila = 'primario' | 'aviso' | 'peligro' | 'neutro';

/** Color del ícono por tono: el ícono comunica el tipo de acción sin una burbuja de fondo. */
const COLOR_ICONO: Record<TonoFila, string> = {
  primario: paleta.primary,
  aviso: paleta.warningStrong,
  peligro: paleta.destructive,
  neutro: paleta.mutedForeground,
};

export interface FilaNavegacionProps {
  titulo: string;
  detalle?: string;
  icono?: LucideIcon;
  tono?: TonoFila;
  onPress: () => void;
  /** Sin borde propio, para listas dentro de una tarjeta. */
  plana?: boolean;
  /**
   * Cosas que esperan una acción del usuario (invitaciones, solicitudes): badge verde de la marca
   * antes del chevron (se omite si es `null`, `undefined` o 0). El ámbar queda para lo que espera
   * envío (cola de sincronización), así se distinguen a simple vista.
   */
  contador?: number | null;
  testID?: string;
  className?: string;
}

export function FilaNavegacion({
  titulo,
  detalle,
  icono: Icono,
  tono = 'primario',
  onPress,
  plana = false,
  contador,
  testID,
  className,
}: FilaNavegacionProps) {
  const conContador = contador !== undefined && contador !== null && contador > 0;
  const etiqueta = [titulo, detalle, conContador ? `${contador} pendientes` : undefined]
    .filter((p) => p !== undefined)
    .join('. ');
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={onPress}
      className={cn(
        'min-h-14 flex-row items-center gap-3.5 px-4 py-3 active:bg-muted',
        plana ? '' : 'rounded-xl border border-border bg-card',
        className,
      )}
    >
      {Icono !== undefined && <Icono size={22} color={COLOR_ICONO[tono]} />}
      <View className="flex-1 gap-0.5">
        <Text className="text-sm font-semibold leading-5 text-titulo">{titulo}</Text>
        {detalle !== undefined && <Text variant="meta">{detalle}</Text>}
      </View>
      {conContador && <Badge variant="default">{String(contador)}</Badge>}
      <ChevronRight size={20} color={paleta.meta} />
    </Pressable>
  );
}
