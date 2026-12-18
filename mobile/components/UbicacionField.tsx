import { LocateFixed, MapPin, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { PermissionNotice } from '@/components/PermissionNotice';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { usePermission } from '@/hooks/usePermission';
import { mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { formatearCoordenadas, obtenerUbicacion, PRECISION_BAJA_M } from '@/services/location';
import type { Coordenadas } from '@/types/forms';

interface UbicacionFieldProps {
  label: string;
  value: Coordenadas | null;
  onChange: (value: Coordenadas | null) => void;
  /** Captura automáticamente al montar si el permiso ya estaba concedido. */
  autoCapturar?: boolean;
}

/** Captura GPS en primer plano con manejo de permiso denegado, GPS apagado y sin señal. */
export function UbicacionField({ label, value, onChange, autoCapturar = false }: UbicacionFieldProps) {
  const { estado, asegurar } = usePermission('ubicacion');
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const montado = useRef(true);
  const autoHecho = useRef(false);

  useEffect(
    () => () => {
      montado.current = false;
    },
    [],
  );

  const capturar = useCallback(async () => {
    setAviso(null);
    if (!(await asegurar())) return;
    setBuscando(true);
    try {
      const r = await obtenerUbicacion();
      if (!montado.current) return;
      if (r.kind === 'servicios_apagados') {
        setAviso('El GPS del teléfono está apagado. Actívalo y vuelve a intentar.');
      } else if (r.kind === 'sin_senal') {
        setAviso('Sin señal GPS. Muévete a un lugar despejado y reintenta, o guarda sin ubicación.');
      } else {
        onChange(r.coords);
        if (r.fuente === 'ultima_conocida') {
          setAviso('Se usó la última ubicación conocida (menos de 5 min).');
        }
      }
    } catch (error) {
      console.warn('No se pudo obtener la ubicación', error);
      if (montado.current) setAviso(mensajeAmigable(error, 'ubicacion'));
    } finally {
      if (montado.current) setBuscando(false);
    }
  }, [asegurar, onChange]);

  useEffect(() => {
    if (autoCapturar && !autoHecho.current && value === null && estado === 'concedido') {
      autoHecho.current = true;
      void capturar();
    }
  }, [autoCapturar, estado, value, capturar]);

  const precisionBaja = value?.precision_m != null && value.precision_m > PRECISION_BAJA_M;

  return (
    <View className="gap-2">
      <Label>{label}</Label>
      <View className="min-h-12 flex-row items-center gap-3 rounded-lg border border-input bg-card pl-3">
        <MapPin size={20} color={value !== null ? paleta.primary : paleta.meta} />
        <Text className={value !== null ? 'flex-1 text-sm text-titulo' : 'flex-1 text-sm text-meta'}>
          {value !== null ? formatearCoordenadas(value) : 'Sin ubicación registrada'}
        </Text>
        {value !== null && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quitar ubicación"
            className="h-12 w-12 items-center justify-center active:opacity-60"
            onPress={() => onChange(null)}
          >
            <X size={20} color={paleta.mutedForeground} />
          </Pressable>
        )}
      </View>
      {precisionBaja && (
        <Text className="text-xs font-medium text-warning-strong">Precisión baja: espera unos segundos y vuelve a capturar.</Text>
      )}
      {aviso !== null && <Text className="text-xs font-medium text-warning-strong">{aviso}</Text>}
      <PermissionNotice tipo="ubicacion" estado={estado} />
      <Button
        variant="outline"
        icono={LocateFixed}
        loading={buscando}
        loadingText="Buscando señal GPS…"
        disabled={estado === 'bloqueado'}
        onPress={() => void capturar()}
      >
        {value === null ? 'Usar mi ubicación' : 'Actualizar ubicación'}
      </Button>
    </View>
  );
}
