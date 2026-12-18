/**
 * Insignias semánticas de estado: sincronización offline, revisión profesional y estado del
 * tratamiento. Los textos
 * salen de `types/` (los mismos que ya ve el usuario en SyncBadge y en la bandeja). Cada estado
 * lleva ícono + texto (nunca solo color) y una etiqueta accesible con prefijo, para que TalkBack
 * distinga «Envío: Pendiente de envío» de «Revisión: Pendiente de revisión».
 */
import {
  Ban,
  CircleCheck,
  CircleExclamationPoint,
  ClipboardList,
  CloudCheck,
  Clock,
  FileQuestionMark,
  History,
  Hourglass,
  ShieldCheck,
  ShieldX,
  type LucideIcon,
} from 'lucide-react-native';

import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { ETIQUETA_REVISION, ETIQUETA_TRATAMIENTO, type EstadoRevision, type EstadoTratamiento } from '@/types/fase8';
import { ETIQUETA_SYNC, type SyncStatus } from '@/types/local';

export const VARIANTE_SYNC: Record<SyncStatus, BadgeVariant> = {
  synced: 'success',
  pending: 'warning',
  error: 'destructive',
};

export const ICONO_SYNC: Record<SyncStatus, LucideIcon> = {
  synced: CloudCheck,
  pending: Clock,
  error: CircleExclamationPoint,
};

export const VARIANTE_REVISION: Record<EstadoRevision, BadgeVariant> = {
  pendiente_revision: 'secondary',
  requiere_antecedentes: 'warning',
  aceptada: 'success',
  rechazada: 'destructive',
};

export const ICONO_REVISION: Record<EstadoRevision, LucideIcon> = {
  pendiente_revision: Hourglass,
  requiere_antecedentes: FileQuestionMark,
  aceptada: ShieldCheck,
  rechazada: ShieldX,
};

export const VARIANTE_TRATAMIENTO: Record<EstadoTratamiento, BadgeVariant> = {
  prescrito: 'warning',
  aplicado: 'success',
  anulado: 'secondary',
  historico: 'outline',
};

export const ICONO_TRATAMIENTO: Record<EstadoTratamiento, LucideIcon> = {
  prescrito: ClipboardList,
  aplicado: CircleCheck,
  anulado: Ban,
  historico: History,
};

export type StatusBadgeProps =
  | { tipo: 'sync'; estado: SyncStatus; className?: string }
  | { tipo: 'revision'; estado: EstadoRevision; className?: string }
  | { tipo: 'tratamiento'; estado: EstadoTratamiento; className?: string };

export function StatusBadge(props: StatusBadgeProps) {
  if (props.tipo === 'sync') {
    const texto = ETIQUETA_SYNC[props.estado];
    return (
      <Badge
        variant={VARIANTE_SYNC[props.estado]}
        icono={ICONO_SYNC[props.estado]}
        accessibilityLabel={`Envío: ${texto}`}
        className={props.className}
      >
        {texto}
      </Badge>
    );
  }
  if (props.tipo === 'tratamiento') {
    const texto = ETIQUETA_TRATAMIENTO[props.estado];
    return (
      <Badge
        variant={VARIANTE_TRATAMIENTO[props.estado]}
        icono={ICONO_TRATAMIENTO[props.estado]}
        accessibilityLabel={`Tratamiento: ${texto}`}
        className={props.className}
      >
        {texto}
      </Badge>
    );
  }
  const texto = ETIQUETA_REVISION[props.estado];
  return (
    <Badge
      variant={VARIANTE_REVISION[props.estado]}
      icono={ICONO_REVISION[props.estado]}
      accessibilityLabel={`Revisión: ${texto}`}
      className={props.className}
    >
      {texto}
    </Badge>
  );
}
