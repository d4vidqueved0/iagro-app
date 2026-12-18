/**
 * Sincronización con la app abierta: manual ("Sincronizar ahora") y automática al
 * recuperar conexión, al volver a primer plano, tras guardar con red, si quedan
 * reintentos programados (cada minuto), cada 2 minutos mientras la app está en primer plano
 * (QA 2026-12: sin recargar a mano) y al entrar a una pestaña si la última fue hace más de 30 s.
 * Mejoras V3: con la app en primer plano, una señal de Supabase Realtime (`useSenalesRealtime`)
 * sincroniza al segundo de que otro usuario cambie algo; mientras el canal está conectado, la
 * periódica pasa a cada 3 min (respaldo si el canal muere sin avisar). Nunca en segundo plano
 * (CLAUDE.md §2).
 *
 * QA final: las señales Realtime y `solicitar()` (tras guardar, invitar o responder) hacen una
 * sincronización RÁPIDA (sin reconciliar borrados remotos); la periódica, la manual, la de
 * arranque y la de volver a primer plano son COMPLETAS.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { getUltimaSincronizacion, setUltimaSincronizacion } from '@/db/repositories/meta';
import { countPendientes } from '@/db/repositories/syncQueue';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useSenalesRealtime } from '@/hooks/useSenalesRealtime';
import { revisarInvitacionesRecibidas, revisarRespuestasInvitacion } from '@/services/avisosInvitaciones';
import { revisarDictamenesRecibidos, revisarObservacionesPorRevisar } from '@/services/avisosRevision';
import { notificarAlertasRecibidas } from '@/services/notificacionesAlertaRoya';
import { consultarClima } from '@/services/openMeteo';
import { sha256Hex } from '@/services/photoPipeline';
import { eliminarEvidencia, leerJpeg } from '@/services/photoStorage';
import { getSupabase } from '@/services/supabase';
import { crearRunner, type ModoSync } from '@/services/sync/runner';
import { crearRevisionApiApp, despertarServidorApp } from '@/services/inferenceApp';
import { crearSupabaseDescarga } from '@/services/sync/supabaseDescarga';
import { crearSupabaseGateway } from '@/services/sync/supabaseGateway';
import type { ResumenSync } from '@/services/sync/types';

const REINTENTO_MS = 60_000;
/** Sincronización periódica con la app abierta y en primer plano. */
export const INTERVALO_SYNC_MS = 120_000;
/** Con el canal Realtime conectado, la periódica queda como respaldo (el canal puede morir sin avisar). */
export const INTERVALO_SYNC_REALTIME_MS = 180_000;
/** Al entrar a una pestaña se sincroniza si la última empezó hace más de esto. */
export const VIGENCIA_AL_ENTRAR_MS = 30_000;
/** Tope de la carga inicial sin red ni descarga previa: luego se ve el estado vacío real. */
export const TOPE_CARGA_INICIAL_MS = 10_000;

interface SyncContextValue {
  sincronizando: boolean;
  /**
   * `true` desde que se monta (inicio de sesión) hasta que termina la primera sincronización,
   * si hay red o si el teléfono aún no tiene ninguna descarga (`ultima_sincronizacion`). Las
   * pestañas muestran el esqueleto en lugar de un falso «Sin predios».
   */
  sincronizandoInicial: boolean;
  pendientes: number | null;
  ultima: { fin: string; resumen: ResumenSync } | null;
  error: string | null;
  /** Aumenta tras cada ejecución; las pantallas lo usan para recargar datos locales. */
  version: number;
  sincronizar: () => Promise<void>;
  /** Pide una sincronización si hay red (p. ej. tras guardar un registro). */
  solicitar: () => void;
  /** Sincroniza si hay red y la última empezó hace más de `ms` (al entrar a una pestaña). */
  sincronizarSiViejo: (ms?: number) => void;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const usuarioId = useUserId();
  const { db } = useDatabase();
  const { isOnline } = useNetworkStatus();
  const [sincronizando, setSincronizando] = useState(false);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [ultima, setUltima] = useState<SyncContextValue['ultima']>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [primeraTerminada, setPrimeraTerminada] = useState(false);
  const [topeVencido, setTopeVencido] = useState(false);
  /** `undefined` mientras se lee `app_meta`; luego la fecha o `null`. */
  const [ultimaLocal, setUltimaLocal] = useState<string | null | undefined>(undefined);
  const onlineRef = useRef(isOnline);
  useEffect(() => {
    onlineRef.current = isOnline;
  }, [isOnline]);
  /** Inicio de la última sincronización (ms); 0 si aún no hubo ninguna. */
  const ultimoInicio = useRef(0);
  // Al arrancar el estado puede ser `unknown`: solo `background` cuenta como fuera de primer plano.
  const [enPrimerPlano, setEnPrimerPlano] = useState(AppState.currentState !== 'background');
  /** Sincronización en curso y señal Realtime llegada mientras tanto (se repite una sola vez). */
  const enCurso = useRef(false);
  const otraPendiente = useRef(false);

  const runner = useMemo(
    () =>
      crearRunner((modo) => ({
        db,
        usuarioId,
        remoto: crearSupabaseGateway(getSupabase(), crearRevisionApiApp()),
        descarga: {
          remoto: crearSupabaseDescarga(getSupabase()),
          borrarArchivo: eliminarEvidencia,
          reconciliar: modo === 'completa',
        },
        clima: (lat, lng, fecha) => consultarClima(lat, lng, fecha),
        leerJpeg: async (path) => new Uint8Array(await leerJpeg(path)),
        sha256: sha256Hex,
        now: () => new Date(),
      })),
    [db, usuarioId],
  );

  const refrescarPendientes = useCallback(async () => {
    setPendientes(await countPendientes(db));
  }, [db]);

  const sincronizar = useCallback(async (modo: ModoSync = 'completa') => {
    if (!onlineRef.current) {
      setError('Sin conexión: los registros se enviarán al recuperar la red.');
      return;
    }
    ultimoInicio.current = Date.now();
    enCurso.current = true;
    setSincronizando(true);
    setError(null);
    // Los dictámenes y prescripciones pasan por FastAPI: se despierta el backend mientras sube el resto.
    despertarServidorApp();
    try {
      const resumen = await runner.ejecutar(modo);
      const fin = new Date().toISOString();
      setUltima({ fin, resumen });
      if (resumen.interrumpida === null && resumen.errorDescarga === null) {
        await setUltimaSincronizacion(db, fin).catch(() => undefined);
        setUltimaLocal(fin);
      }
      if (resumen.interrumpida !== null) setError(resumen.interrumpida);
      // Alertas de roya cercana recién descargadas: notificación local (si hay permiso).
      await notificarAlertasRecibidas(db, usuarioId).catch(() => undefined);
      // Invitaciones (agrónomo) y respuestas a las propias (dueño): contador y aviso local.
      if (resumen.interrumpida === null) await revisarInvitacionesRecibidas(db).catch(() => undefined);
      await revisarRespuestasInvitacion(db, usuarioId).catch(() => undefined);
      // Observaciones por revisar (agrónomo) y dictámenes recibidos (agricultor).
      await revisarObservacionesPorRevisar(db, usuarioId).catch(() => undefined);
      await revisarDictamenesRecibidos(db, usuarioId).catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      enCurso.current = false;
      setSincronizando(false);
      setPrimeraTerminada(true);
      setVersion((v) => v + 1);
      await refrescarPendientes().catch(() => undefined);
    }
  }, [db, usuarioId, runner, refrescarPendientes]);

  // Carga inicial: se lee si el teléfono ya tiene una descarga previa.
  useEffect(() => {
    let vigente = true;
    getUltimaSincronizacion(db)
      .then((v) => vigente && setUltimaLocal(v))
      .catch(() => vigente && setUltimaLocal(null));
    return () => {
      vigente = false;
    };
  }, [db]);

  // Sin red y sin ninguna descarga previa se espera a la red, con tope para no dejar el
  // esqueleto indefinidamente.
  useEffect(() => {
    if (primeraTerminada || isOnline || ultimaLocal !== null) return undefined;
    const t = setTimeout(() => setTopeVencido(true), TOPE_CARGA_INICIAL_MS);
    return () => clearTimeout(t);
  }, [primeraTerminada, isOnline, ultimaLocal]);
  // Sin red pero con datos ya descargados no hay que esperar.
  const sincronizandoInicial = !primeraTerminada && !topeVencido && (isOnline || typeof ultimaLocal !== 'string');

  const solicitar = useCallback(() => {
    void refrescarPendientes().catch(() => undefined);
    if (onlineRef.current) void sincronizar('rapida');
  }, [refrescarPendientes, sincronizar]);

  // Al montar y cada vez que se recupera la conexión (con un breve margen ante cambios de red
  // intermitentes en zonas rurales).
  useEffect(() => {
    const t = setTimeout(() => {
      void refrescarPendientes().catch(() => undefined);
      if (isOnline) void sincronizar();
    }, 1_500);
    return () => clearTimeout(t);
  }, [isOnline, refrescarPendientes, sincronizar]);

  // Al volver a primer plano.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      setEnPrimerPlano(s === 'active');
      if (s === 'active' && onlineRef.current) void sincronizar();
    });
    return () => sub.remove();
  }, [sincronizar]);

  // Señales Realtime: solo con sesión, red y primer plano.
  const alSenal = useCallback(() => {
    if (enCurso.current) {
      otraPendiente.current = true;
      return;
    }
    if (onlineRef.current) void sincronizar('rapida');
  }, [sincronizar]);
  const realtimeConectado = useSenalesRealtime({
    activo: isOnline && enPrimerPlano,
    usuarioId,
    onSenal: alSenal,
  });

  // Periódica: cada 2 min (10 min con Realtime conectado) con la app en primer plano y con red. Tras cada sincronización (cambia
  // `sincronizando`) se vuelve a programar; en segundo plano se cancela.
  useEffect(() => {
    if (!isOnline || !enPrimerPlano || sincronizando) return undefined;
    const t = setTimeout(() => void sincronizar(), realtimeConectado ? INTERVALO_SYNC_REALTIME_MS : INTERVALO_SYNC_MS);
    return () => clearTimeout(t);
  }, [isOnline, enPrimerPlano, sincronizando, sincronizar, realtimeConectado]);

  // Señal Realtime que llegó durante una sincronización (incluye el eco de lo que se acaba de
  // subir): una sola sincronización más al terminar. La descarga no escribe en el servidor, así
  // que no hay ciclo.
  useEffect(() => {
    if (sincronizando || !otraPendiente.current) return;
    otraPendiente.current = false;
    if (onlineRef.current) void sincronizar('rapida');
  }, [sincronizando, sincronizar]);

  const sincronizarSiViejo = useCallback(
    (ms: number = VIGENCIA_AL_ENTRAR_MS) => {
      if (!onlineRef.current || Date.now() - ultimoInicio.current < ms) return;
      void sincronizar();
    },
    [sincronizar],
  );

  // Reintentos programados (espera exponencial) mientras haya red y pendientes.
  useEffect(() => {
    if (!isOnline || sincronizando || pendientes === null || pendientes === 0) return undefined;
    const t = setTimeout(() => void sincronizar('rapida'), REINTENTO_MS);
    return () => clearTimeout(t);
  }, [isOnline, sincronizando, pendientes, sincronizar]);

  const value = useMemo<SyncContextValue>(
    () => ({
      sincronizando,
      sincronizandoInicial,
      pendientes,
      ultima,
      error,
      version,
      sincronizar,
      solicitar,
      sincronizarSiViejo,
    }),
    [sincronizando, sincronizandoInicial, pendientes, ultima, error, version, sincronizar, solicitar, sincronizarSiViejo],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (ctx === null) throw new Error('useSync debe usarse dentro de <SyncProvider>.');
  return ctx;
}
