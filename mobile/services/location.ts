/**
 * Lectura GPS en primer plano, pensada para el campo sin red:
 * posición actual con tiempo límite y, si no llega, la última conocida reciente.
 */
import * as Location from 'expo-location';

import type { Coordenadas } from '@/types/forms';

export const GPS_TIMEOUT_MS = 20_000;
/** Precisión a partir de la cual se advierte (sin bloquear el guardado). */
export const PRECISION_BAJA_M = 50;
const ULTIMA_CONOCIDA_MAX_EDAD_MS = 5 * 60_000;

export type ResultadoUbicacion =
  | { kind: 'ok'; coords: Coordenadas; fuente: 'actual' | 'ultima_conocida' }
  | { kind: 'servicios_apagados' }
  | { kind: 'sin_senal' };

class Timeout extends Error {}

function conTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Timeout()), ms);
  });
  return Promise.race([promise, limite]).finally(() => clearTimeout(timer));
}

export function aCoordenadas(loc: Location.LocationObject): Coordenadas {
  return {
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    precision_m: loc.coords.accuracy ?? null,
  };
}

/** Requiere el permiso de ubicación ya concedido. */
export async function obtenerUbicacion(timeoutMs: number = GPS_TIMEOUT_MS): Promise<ResultadoUbicacion> {
  if (!(await Location.hasServicesEnabledAsync())) return { kind: 'servicios_apagados' };

  try {
    const actual = await conTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      timeoutMs,
    );
    return { kind: 'ok', coords: aCoordenadas(actual), fuente: 'actual' };
  } catch {
    // Tiempo agotado o sin fix del proveedor: se intenta la última posición conocida.
  }

  const ultima = await Location.getLastKnownPositionAsync({ maxAge: ULTIMA_CONOCIDA_MAX_EDAD_MS });
  return ultima === null
    ? { kind: 'sin_senal' }
    : { kind: 'ok', coords: aCoordenadas(ultima), fuente: 'ultima_conocida' };
}

export function formatearCoordenadas(c: Coordenadas): string {
  const precision = c.precision_m !== null ? ` (±${Math.round(c.precision_m)} m)` : '';
  return `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}${precision}`;
}
