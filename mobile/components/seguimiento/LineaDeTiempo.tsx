import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { EvolucionBadge } from '@/components/seguimiento/EvolucionBadge';
import { MiniaturasHito } from '@/components/seguimiento/MiniaturasHito';
import { StatusBadge } from '@/components/ui/status-badge';
import { cn } from '@/lib/utils';
import { formatearFecha, formatearFechaHora } from '@/services/format';
import type { Hito } from '@/services/seguimiento';
import type { FotografiaLocal } from '@/types/local';

const TITULO: Record<Hito['tipo'], string> = {
  deteccion: 'Diagnóstico inicial',
  prescripcion: 'Prescripción del agrónomo',
  aplicacion: 'Aplicación registrada',
  control: 'Control',
};

function Contenido({ hito, fotos, online }: { hito: Hito; fotos: readonly FotografiaLocal[]; online: boolean }) {
  const titulo = hito.tipo === 'control' ? `${TITULO.control} ${hito.numero}` : TITULO[hito.tipo];
  // La aplicación es una fecha (DATE); el resto, instantes.
  const fecha = hito.tipo === 'aplicacion' ? formatearFecha(hito.fecha) : formatearFechaHora(hito.fecha);
  return (
    <View className="flex-1 gap-1 pb-4">
      <Text className="text-sm font-semibold text-titulo">{titulo}</Text>
      <Text className="text-xs font-medium text-meta">{fecha}</Text>
      {(hito.tipo === 'deteccion' || hito.tipo === 'control') && (
        <>
          {hito.observacion.notas !== null && (
            <Text className="text-sm leading-5 text-cuerpo" numberOfLines={2}>
              {hito.observacion.notas}
            </Text>
          )}
          <View className="flex-row flex-wrap gap-2">
            {hito.tipo === 'control' && hito.observacion.evolucion_observada !== null && (
              <EvolucionBadge evolucion={hito.observacion.evolucion_observada} />
            )}
            <StatusBadge tipo="revision" estado={hito.observacion.estado_revision} />
            <StatusBadge tipo="sync" estado={hito.observacion.sync_status} />
          </View>
          <MiniaturasHito fotos={fotos} online={online} />
        </>
      )}
    </View>
  );
}

/**
 * Línea de tiempo cronológica del tratamiento (skill agritech-ui-design): diagnóstico inicial →
 * prescripción → aplicación → controles, con la evolución, los estados de red y revisión y todas
 * las fotos de cada observación. Tocar una observación abre su detalle.
 */
export function LineaDeTiempo({
  hitos,
  fotos,
  online,
}: {
  hitos: readonly Hito[];
  /** Fotos por id de observación (`LineaDeTiempo.fotos` del repositorio). */
  fotos: Readonly<Record<string, readonly FotografiaLocal[]>>;
  online: boolean;
}) {
  const router = useRouter();
  return (
    <View accessibilityRole="list">
      {hitos.map((h, i) => {
        const ultimo = i === hitos.length - 1;
        const obs = h.tipo === 'deteccion' || h.tipo === 'control' ? h.observacion : null;
        return (
          <Pressable
            key={`${h.tipo}-${obs?.id ?? i}`}
            accessibilityRole={obs !== null ? 'button' : undefined}
            disabled={obs === null}
            onPress={() => obs !== null && router.push({ pathname: '/observaciones/[id]', params: { id: obs.id } })}
            className="min-h-12 flex-row gap-3 active:opacity-80"
          >
            <View className="w-5 items-center">
              <View
                className={cn(
                  'mt-1 h-4 w-4 rounded-full border-2',
                  h.tipo === 'control' ? 'border-primary bg-card' : 'border-primary bg-primary',
                )}
              />
              {!ultimo && <View className="w-0.5 flex-1 bg-border" />}
            </View>
            <Contenido hito={h} fotos={obs !== null ? (fotos[obs.id] ?? []) : []} online={online} />
          </Pressable>
        );
      })}
    </View>
  );
}
