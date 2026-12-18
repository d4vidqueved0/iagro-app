import { Check, X } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FilaDato } from '@/components/ui/fila-dato';
import { Text } from '@/components/ui/text';
import type { AccionEnCurso } from '@/hooks/pantallas/useSolicitudesAdmin';
import { formatearFecha } from '@/services/format';
import type { SolicitudAgronomoPendiente } from '@/types/fase8';

interface Props {
  solicitud: SolicitudAgronomoPendiente;
  enCurso: AccionEnCurso | null;
  onAprobar: () => void;
  onRechazar: () => void;
}

/**
 * Solicitud de agrónomo pendiente (admin): los datos para validar en un solo bloque blanco con
 * divisores (skill §5) y las dos acciones de 48 px. Mientras una solicitud se resuelve, las demás
 * quedan deshabilitadas.
 */
export function SolicitudCard({ solicitud: s, enCurso, onAprobar, onRechazar }: Props) {
  const esta = enCurso?.usuarioId === s.usuario_id;
  const bloqueada = enCurso !== null && !esta;
  return (
    <View testID={`solicitud-${s.usuario_id}`} className="gap-3 rounded-2xl border border-border bg-card p-4">
      <View className="gap-0.5">
        <Text variant="meta">Nombre completo</Text>
        <Text variant="tarjeta">{s.nombre_visible ?? 'Sin nombre registrado'}</Text>
      </View>
      <View className="border-t border-border">
        <FilaDato etiqueta="Correo" valor={s.email} seleccionable />
        <FilaDato etiqueta="Teléfono" valor={s.telefono ?? 'Sin teléfono'} mono seleccionable />
        <FilaDato
          etiqueta="N° de registro profesional"
          valor={s.registro_profesional ?? 'Sin registro'}
          mono
          seleccionable
        />
        <FilaDato
          etiqueta="Fecha de solicitud"
          valor={s.solicitud_agronomo_at !== null ? formatearFecha(s.solicitud_agronomo_at) : 'Sin fecha'}
          ultima
        />
      </View>
      <View className="flex-row gap-3">
        <Button
          className="min-h-12 flex-1"
          icono={Check}
          loading={esta && enCurso?.aprobar === true}
          loadingText="Aprobando…"
          disabled={bloqueada || esta}
          onPress={onAprobar}
        >
          Aprobar
        </Button>
        <Button
          className="min-h-12 flex-1"
          variant="destructive-outline"
          icono={X}
          loading={esta && enCurso?.aprobar === false}
          loadingText="Rechazando…"
          disabled={bloqueada || esta}
          onPress={onRechazar}
        >
          Rechazar
        </Button>
      </View>
    </View>
  );
}
