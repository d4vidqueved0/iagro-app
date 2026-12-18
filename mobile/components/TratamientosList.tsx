import { useRouter } from 'expo-router';
import { FlaskConical, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { FilaVacia } from '@/components/ui/fila-vacia';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { formatearFecha } from '@/services/format';
import { ETIQUETA_TRATAMIENTO } from '@/types/fase8';
import { productoMostrado, subparcelaMostrada, type TratamientoConVista } from '@/lib/tratamientos';

interface Props {
  tratamientos: readonly TratamientoConVista[];
  /** Alta (Fase 8: solo el agrónomo prescribe, sobre una observación aceptada). */
  onAgregar?: (() => void) | undefined;
  etiquetaAgregar?: string;
}

function resumen(t: TratamientoConVista): string {
  if (t.estado === 'historico') {
    return `${formatearFecha(t.fecha_aplicacion)} · ${productoMostrado(t)}${t.dosis !== null ? ` · ${t.dosis}` : ''}`;
  }
  const producto = productoMostrado(t);
  const registro = t.numero_registro_sag_snap !== null ? ` (SAG ${t.numero_registro_sag_snap})` : '';
  return `${producto}${registro} · ${t.dosis_prescrita ?? t.dosis ?? ''}`;
}

function detalle(t: TratamientoConVista): string {
  switch (t.estado) {
    case 'prescrito':
      return `Prescrito el ${formatearFecha(t.fecha_prescripcion)} · pendiente de aplicación`;
    case 'aplicado':
      return `Aplicado el ${formatearFecha(t.fecha_aplicacion)}${
        t.fecha_fin_carencia !== null ? ` · carencia hasta ${formatearFecha(t.fecha_fin_carencia)}` : ''
      }`;
    case 'anulado':
      return `Anulado${t.motivo_anulacion !== null ? `: ${t.motivo_anulacion}` : ''}`;
    case 'historico':
      return ETIQUETA_TRATAMIENTO.historico;
  }
}

export function TratamientosList({ tratamientos, onAgregar, etiquetaAgregar = 'Prescribir' }: Props) {
  return (
    <View className="gap-2">
      <EncabezadoSeccion
        titulo="Tratamientos"
        contador={tratamientos.length}
        accion={
          onAgregar !== undefined ? (
            <Button variant="ghost" icono={Plus} className="px-2" onPress={onAgregar}>
              {etiquetaAgregar}
            </Button>
          ) : undefined
        }
      />
      {tratamientos.length === 0 ? (
        <FilaVacia icono={FlaskConical} texto="Sin tratamientos prescritos" />
      ) : (
        tratamientos.map((t) => <TratamientoFila key={t.id} tratamiento={t} />)
      )}
    </View>
  );
}

/** Fila de un tratamiento; `predio` se muestra cuando la lista mezcla predios (pestaña Gestión). */
export function TratamientoFila({ tratamiento: t, predio }: { tratamiento: TratamientoConVista; predio?: string }) {
  const subparcela = subparcelaMostrada(t);
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      className={cn(
        'min-h-12 gap-1 rounded-2xl border border-border bg-card p-4 active:bg-muted',
        t.estado === 'anulado' && 'opacity-60',
      )}
      onPress={() => router.push({ pathname: '/tratamientos/[id]', params: { id: t.id } })}
    >
      {predio !== undefined && <Text variant="meta" className="text-primary">{predio}</Text>}
      <Text variant="tarjeta" className="text-sm">
        {resumen(t)}
      </Text>
      <Text variant="meta">{detalle(t)}</Text>
      {t.ingrediente_activo_snap !== null && <Text variant="meta">{t.ingrediente_activo_snap}</Text>}
      {subparcela !== null && <Text variant="meta">{`Subparcela: ${subparcela}`}</Text>}
      <StatusBadge tipo="sync" estado={t.sync_status} className="mt-1" />
    </Pressable>
  );
}
