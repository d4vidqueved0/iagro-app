/**
 * Señales de Supabase Realtime (Mejoras V3). Con la app en primer plano se abre un canal
 * `postgres_changes` sobre las tablas que traen trabajo de otros usuarios. Cada evento es solo una
 * SEÑAL: su contenido no se guarda; se pide la sincronización incremental de siempre, que
 * mantiene un solo camino de datos (reconciliación, RLS y avisos locales).
 *
 * - Solo INSERT y UPDATE: Supabase entrega los DELETE sin filtrar por RLS (migración
 *   `20261212000001_realtime_senales.sql`); los borrados llegan con la sincronización periódica.
 * - Las ráfagas se agrupan: una sola sincronización `ESPERA_SENAL_MS` después del último evento.
 * - Módulo puro (cliente inyectado) para probarlo sin red.
 */

/** Tablas publicadas en `supabase_realtime` (debe coincidir con la migración). */
export const TABLAS_SENAL = ['observaciones', 'predio_profesionales', 'tratamientos', 'alertas_roya_recibidas'] as const;

/** Espera para agrupar varios eventos seguidos en una sola sincronización. */
export const ESPERA_SENAL_MS = 1_000;

/**
 * Esperas antes de reabrir un canal que se cayó (error, tiempo agotado o cierre del servidor,
 * p. ej. por token vencido). Sin esto el canal quedaba muerto hasta reiniciar la app (QA final).
 */
export const ESPERAS_REAPERTURA_MS = [2_000, 5_000, 15_000, 30_000] as const;

export type EstadoCanal = 'conectado' | 'desconectado';

/** Lo mínimo del canal de supabase-js que se usa (permite un doble en las pruebas). */
export interface CanalSenales {
  on(
    tipo: 'postgres_changes',
    filtro: { event: 'INSERT' | 'UPDATE'; schema: 'public'; table: string },
    callback: () => void,
  ): CanalSenales;
  subscribe(callback?: (status: string) => void): unknown;
}

export interface ClienteSenales {
  channel(nombre: string): CanalSenales;
  removeChannel(canal: CanalSenales): Promise<unknown>;
}

export interface OpcionesSenales {
  cliente: ClienteSenales;
  usuarioId: string;
  /** Se llama una vez por ráfaga de eventos. */
  onSenal: () => void;
  onEstado: (estado: EstadoCanal) => void;
  esperaMs?: number;
}

/**
 * Abre el canal y devuelve la función que lo cierra (y cancela la señal en espera). Si el canal
 * se cae sin que se haya pedido cerrarlo, se reabre con espera creciente
 * (`ESPERAS_REAPERTURA_MS`); al volver a suscribirse se pide una señal, por lo perdido mientras
 * estuvo caído.
 */
export function abrirSenales({ cliente, usuarioId, onSenal, onEstado, esperaMs = ESPERA_SENAL_MS }: OpcionesSenales): () => void {
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  let reapertura: ReturnType<typeof setTimeout> | null = null;
  let cerrado = false;
  let intento = 0;
  let caido = false;
  let canal: CanalSenales | null = null;

  const alEvento = (): void => {
    if (cerrado) return;
    if (temporizador !== null) clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      temporizador = null;
      if (!cerrado) onSenal();
    }, esperaMs);
  };

  const abrir = (): void => {
    reapertura = null;
    let nuevo = cliente.channel(`senales:${usuarioId}`);
    for (const table of TABLAS_SENAL) {
      for (const event of ['INSERT', 'UPDATE'] as const) {
        nuevo = nuevo.on('postgres_changes', { event, schema: 'public', table }, alEvento);
      }
    }
    canal = nuevo;
    const este = nuevo;
    nuevo.subscribe((status) => {
      if (cerrado || canal !== este) return;
      if (status === 'SUBSCRIBED') {
        onEstado('conectado');
        if (caido) alEvento(); // Lo que cambió mientras el canal estaba caído.
        caido = false;
        intento = 0;
        return;
      }
      onEstado('desconectado');
      if (status !== 'CHANNEL_ERROR' && status !== 'TIMED_OUT' && status !== 'CLOSED') return;
      if (reapertura !== null) return;
      caido = true;
      canal = null;
      void cliente.removeChannel(este).catch(() => undefined);
      const espera = ESPERAS_REAPERTURA_MS[Math.min(intento, ESPERAS_REAPERTURA_MS.length - 1)] ?? 30_000;
      intento += 1;
      reapertura = setTimeout(abrir, espera);
    });
  };

  abrir();

  return () => {
    cerrado = true;
    if (temporizador !== null) clearTimeout(temporizador);
    if (reapertura !== null) clearTimeout(reapertura);
    onEstado('desconectado');
    if (canal !== null) void cliente.removeChannel(canal).catch(() => undefined);
  };
}
