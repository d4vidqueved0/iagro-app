import { Minus, ShieldCheck, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react-native';

import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { ETIQUETA_EVOLUCION, type EvolucionObservada } from '@/types/seguimiento';

/** Colores semánticos de la evolución (skill agritech-ui-design): mejora y control en verde. */
export const VARIANTE_EVOLUCION: Record<EvolucionObservada, BadgeVariant> = {
  en_mejoria: 'success',
  controlado: 'success',
  sin_cambios: 'secondary',
  empeorando: 'destructive',
};

/** Ícono por evolución: el estado no depende solo del color (UX Etapa A). */
export const ICONO_EVOLUCION: Record<EvolucionObservada, LucideIcon> = {
  en_mejoria: TrendingUp,
  controlado: ShieldCheck,
  sin_cambios: Minus,
  empeorando: TrendingDown,
};

export function EvolucionBadge({ evolucion, className }: { evolucion: EvolucionObservada; className?: string }) {
  const texto = ETIQUETA_EVOLUCION[evolucion];
  return (
    <Badge
      variant={VARIANTE_EVOLUCION[evolucion]}
      icono={ICONO_EVOLUCION[evolucion]}
      accessibilityLabel={`Evolución: ${texto}`}
      className={className}
    >
      {texto}
    </Badge>
  );
}
