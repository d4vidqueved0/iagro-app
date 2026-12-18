import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { crearMonitorRed, type EstadoRed, type MonitorRed } from '@/services/monitorRed';

export type NetworkStatus = EstadoRed;

let monitor: MonitorRed | null = null;

/** Un solo monitor para toda la app (ver `services/monitorRed.ts`). */
function obtenerMonitor(): MonitorRed {
  monitor ??= crearMonitorRed({
    leer: () => getNetworkStateAsync(),
    suscribirRed: (fn) => {
      const sub = addNetworkStateListener(fn);
      return () => sub.remove();
    },
    // Al arrancar el estado puede ser 'unknown': solo 'background' cuenta como segundo plano.
    appActiva: () => AppState.currentState !== 'background',
    suscribirApp: (fn) => {
      const sub = AppState.addEventListener('change', (s) => fn(s !== 'background'));
      return () => sub.remove();
    },
    programar: (fn, ms) => setTimeout(fn, ms),
    cancelar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  });
  return monitor;
}

const suscribir = (fn: () => void): (() => void) => obtenerMonitor().suscribir(fn);
const leerEstado = (): EstadoRed => obtenerMonitor().obtener();

/**
 * Estado de red confirmado: «sin conexión» solo tras confirmarlo en primer plano (sin falsos
 * avisos al volver de segundo plano ni por caídas momentáneas de la validación de Android).
 */
export function useNetworkStatus(): NetworkStatus {
  return useSyncExternalStore(suscribir, leerEstado, leerEstado);
}
