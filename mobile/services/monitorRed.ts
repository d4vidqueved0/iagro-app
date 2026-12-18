/**
 * Estado de red estable para toda la app (un solo monitor, no uno por componente).
 *
 * `expo-network` emite el estado crudo de Android, que da falsos «sin conexión»:
 * - En Android 12+ / MIUI, al pasar la app a segundo plano el sistema bloquea su red
 *   (`activeNetwork` = null) y se emite «desconectado». Al volver, Android avisa el desbloqueo
 *   con `onBlockedStatusChanged`, que expo-network no escucha: el aviso quedaba pegado.
 * - La validación de internet (`NET_CAPABILITY_VALIDATED`) cae un instante al cambiar de antena
 *   o de Wi-Fi.
 *
 * Reglas:
 * - Pasar a «en línea» es inmediato.
 * - Pasar a «sin conexión» exige confirmarlo: se vuelve a consultar tras `GRACIA_MS` y solo se
 *   acepta si sigue sin red y la app está en primer plano.
 * - En segundo plano se ignoran las caídas; al volver a primer plano se consulta de nuevo (y otra
 *   vez a los `REVISION_TARDIA_MS`, porque Android levanta el bloqueo con algo de retraso).
 */

export interface EstadoCrudo {
  isConnected?: boolean | undefined;
  isInternetReachable?: boolean | undefined;
}

export interface EstadoRed {
  /** `true` solo cuando se confirmó que no hay conexión. */
  isOffline: boolean;
  /** `true` solo cuando hay conexión confirmada (dispara la sincronización automática). */
  isOnline: boolean;
}

export interface DepsMonitorRed {
  leer: () => Promise<EstadoCrudo>;
  suscribirRed: (fn: (e: EstadoCrudo) => void) => () => void;
  appActiva: () => boolean;
  suscribirApp: (fn: (activa: boolean) => void) => () => void;
  programar: (fn: () => void, ms: number) => unknown;
  cancelar: (id: unknown) => void;
}

export const GRACIA_MS = 2_500;
export const REVISION_TARDIA_MS = 1_500;

export const ESTADO_DESCONOCIDO: EstadoRed = { isOffline: false, isOnline: false };
const EN_LINEA: EstadoRed = { isOffline: false, isOnline: true };
const SIN_RED: EstadoRed = { isOffline: true, isOnline: false };

/** Clasifica el estado crudo: `null` mientras no se sabe nada. */
export function clasificar(e: EstadoCrudo): 'en_linea' | 'sin_red' | null {
  if (e.isConnected === false || e.isInternetReachable === false) return 'sin_red';
  if (e.isConnected === true) return 'en_linea';
  return null;
}

export interface MonitorRed {
  obtener: () => EstadoRed;
  suscribir: (fn: () => void) => () => void;
  /** Vuelve a consultar el estado real (p. ej. al volver a primer plano). */
  revisar: () => void;
  detener: () => void;
}

export function crearMonitorRed(deps: DepsMonitorRed): MonitorRed {
  let estado: EstadoRed = ESTADO_DESCONOCIDO;
  const oyentes = new Set<() => void>();
  let confirmacion: unknown = null;
  let tardia: unknown = null;
  let detenido = false;

  const publicar = (nuevo: EstadoRed): void => {
    if (nuevo.isOffline === estado.isOffline && nuevo.isOnline === estado.isOnline) return;
    estado = nuevo;
    oyentes.forEach((fn) => fn());
  };

  const cancelarConfirmacion = (): void => {
    if (confirmacion !== null) deps.cancelar(confirmacion);
    confirmacion = null;
  };

  const confirmarCaida = (): void => {
    if (confirmacion !== null) return;
    confirmacion = deps.programar(() => {
      confirmacion = null;
      void deps.leer().then((e) => {
        if (detenido || !deps.appActiva()) return;
        const c = clasificar(e);
        if (c === 'sin_red') publicar(SIN_RED);
        else if (c === 'en_linea') publicar(EN_LINEA);
      }, () => undefined);
    }, GRACIA_MS);
  };

  const aplicar = (e: EstadoCrudo): void => {
    if (detenido) return;
    const c = clasificar(e);
    if (c === 'en_linea') {
      cancelarConfirmacion();
      publicar(EN_LINEA);
    } else if (c === 'sin_red') {
      // En segundo plano Android bloquea la red de la app: no es una caída real.
      if (deps.appActiva()) confirmarCaida();
    }
  };

  const revisar = (): void => {
    void deps.leer().then(aplicar, () => undefined);
  };

  const quitarRed = deps.suscribirRed(aplicar);
  const quitarApp = deps.suscribirApp((activa) => {
    if (!activa) {
      cancelarConfirmacion(); // Una caída detectada al salir no se confirma en segundo plano.
      return;
    }
    revisar();
    if (tardia !== null) deps.cancelar(tardia);
    tardia = deps.programar(() => {
      tardia = null;
      revisar();
    }, REVISION_TARDIA_MS);
  });
  revisar();

  return {
    obtener: () => estado,
    suscribir: (fn) => {
      oyentes.add(fn);
      return () => {
        oyentes.delete(fn);
      };
    },
    revisar,
    detener: () => {
      detenido = true;
      cancelarConfirmacion();
      if (tardia !== null) deps.cancelar(tardia);
      quitarRed();
      quitarApp();
      oyentes.clear();
    },
  };
}
