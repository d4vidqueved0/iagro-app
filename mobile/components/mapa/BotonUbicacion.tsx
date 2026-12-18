/**
 * «Centrar en mi ubicación» sobre el mapa (Bloque 2). Usa la lectura GPS en primer plano de
 * `services/location.ts` (posición actual o última conocida reciente) y mueve la cámara. Funciona
 * sin red: el GPS no necesita datos. Solo se muestra si el permiso de ubicación está concedido.
 */
import type { CameraRef } from '@maplibre/maplibre-react-native';
import { LocateFixed } from 'lucide-react-native';
import { useState, type RefObject } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { obtenerUbicacion } from '@/services/location';
import type { PosicionGeo } from '@/types/forms';

/** Tiempo máximo de espera del GPS al centrar (la lectura completa espera hasta 20 s). */
export const GPS_CENTRAR_MS = 10_000;
export const ZOOM_USUARIO = 17;

const MENSAJE: Record<'servicios_apagados' | 'sin_senal', string> = {
  servicios_apagados: 'Activa el GPS del teléfono',
  sin_senal: 'Sin señal GPS',
};

/** Posición del usuario o el motivo por el que no se obtuvo. */
export async function posicionUsuario(): Promise<PosicionGeo | string> {
  const r = await obtenerUbicacion(GPS_CENTRAR_MS);
  return r.kind === 'ok' ? [r.coords.lng, r.coords.lat] : MENSAJE[r.kind];
}

export function BotonUbicacion({ camara }: { camara: RefObject<CameraRef | null> }) {
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const centrar = async (): Promise<void> => {
    setBuscando(true);
    setAviso(null);
    try {
      const pos = await posicionUsuario();
      if (typeof pos === 'string') setAviso(pos);
      else camara.current?.flyTo({ center: [pos[0], pos[1]], zoom: ZOOM_USUARIO, duration: 600 });
    } catch {
      setAviso('No se pudo leer el GPS');
    } finally {
      setBuscando(false);
    }
  };

  return (
    <View className="absolute bottom-7 right-2 flex-col-reverse items-end gap-1">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Centrar en mi ubicación"
        accessibilityState={{ busy: buscando }}
        disabled={buscando}
        onPress={() => void centrar()}
        className="h-12 w-12 items-center justify-center rounded-full border border-border bg-card active:opacity-80"
      >
        {buscando ? <ActivityIndicator color={paleta.primary} /> : <LocateFixed size={24} color={paleta.primary} />}
      </Pressable>
      {aviso !== null && (
        <Text className="rounded-md bg-card px-2 py-1 text-sm text-destructive" accessibilityLiveRegion="polite">
          {aviso}
        </Text>
      )}
    </View>
  );
}
