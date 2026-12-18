/**
 * Estado vacío o de error (UX Etapa A): ícono limpio (skill §5: sin círculo pastel), título
 * claro, una frase breve y, si corresponde, una acción directa. `tono="error"` para fallos recuperables, con la
 * acción «Reintentar».
 */
import { Inbox, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export interface AccionEstadoVacio {
  etiqueta: string;
  onPress: () => void;
  variante?: 'default' | 'outline';
}

export interface EmptyStateProps {
  titulo: string;
  descripcion?: string;
  icono?: LucideIcon;
  accion?: AccionEstadoVacio;
  tono?: 'neutro' | 'error';
  /** Ocupa toda la pantalla y se centra verticalmente. */
  pantallaCompleta?: boolean;
  /** Versión reducida para secciones dentro de una pantalla. */
  compacto?: boolean;
  className?: string;
}

export function EmptyState({
  titulo,
  descripcion,
  icono: Icono = Inbox,
  accion,
  tono = 'neutro',
  pantallaCompleta = false,
  compacto = false,
  className,
}: EmptyStateProps) {
  const error = tono === 'error';
  return (
    <View
      accessibilityRole={error ? 'alert' : undefined}
      accessibilityLiveRegion={error ? 'polite' : undefined}
      className={cn(
        'items-center gap-3',
        compacto ? 'gap-2 px-4 py-4' : 'px-6 py-10',
        pantallaCompleta && 'flex-1 justify-center',
        className,
      )}
    >
      <Icono size={compacto ? 20 : 22} color={error ? paleta.destructive : paleta.mutedForeground} strokeWidth={2} />
      <Text variant="tarjeta" accessibilityRole="header" className="text-center">
        {titulo}
      </Text>
      {descripcion ? (
        <Text variant="cuerpo" className="max-w-sm text-center">
          {descripcion}
        </Text>
      ) : null}
      {accion ? (
        <Button variant={accion.variante ?? (error ? 'outline' : 'default')} onPress={accion.onPress} className="mt-1 self-center">
          {accion.etiqueta}
        </Button>
      ) : null}
    </View>
  );
}
