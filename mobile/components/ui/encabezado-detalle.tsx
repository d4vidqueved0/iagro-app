/**
 * Cabecera de una pantalla de detalle (UI Etapa 1): título destacado, metadatos con ícono y las
 * insignias de estado. La usan el detalle de la observación, la prescripción y el seguimiento,
 * para que todas las fichas se lean igual. `enTarjeta` la dibuja dentro de una `Card`.
 */
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export interface MetaDetalle {
  texto: string;
  icono?: LucideIcon;
  /** `aviso`: dato que exige atención (p. ej. fin de carencia). */
  tono?: 'neutro' | 'aviso';
}

export function EncabezadoDetalle({
  titulo,
  antetitulo,
  meta = [],
  badges,
  enTarjeta = false,
  className,
}: {
  titulo: string;
  /** Rótulo corto sobre el título (p. ej. «Tratamiento»). */
  antetitulo?: string;
  meta?: readonly (MetaDetalle | null | false)[];
  /** Insignias de estado (`StatusBadge`, `Badge`). */
  badges?: ReactNode;
  enTarjeta?: boolean;
  className?: string;
}) {
  const visibles = meta.filter((m): m is MetaDetalle => m !== null && m !== false);
  const contenido = (
    <>
      <View className="gap-0.5">
        {antetitulo !== undefined && (
          <Text variant="meta" className="uppercase tracking-wide">
            {antetitulo}
          </Text>
        )}
        <Text variant="titulo" className="text-xl">
          {titulo}
        </Text>
      </View>
      {visibles.map((m) => {
        const aviso = m.tono === 'aviso';
        const Icono = m.icono;
        return (
          <View key={m.texto} className="flex-row items-center gap-2">
            {Icono !== undefined && <Icono size={16} color={aviso ? paleta.warningStrong : paleta.meta} />}
            <Text variant="cuerpo" className={cn('flex-1', aviso && 'font-semibold text-warning-strong')}>
              {m.texto}
            </Text>
          </View>
        );
      })}
      {badges !== undefined && <View className="flex-row flex-wrap gap-2">{badges}</View>}
    </>
  );
  return enTarjeta ? (
    <Card className={cn('gap-2', className)}>{contenido}</Card>
  ) : (
    <View className={cn('gap-2', className)}>{contenido}</View>
  );
}
