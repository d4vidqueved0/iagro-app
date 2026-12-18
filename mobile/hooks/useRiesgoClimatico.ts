/**
 * Riesgo climático de un predio (Bloque 4): muestra lo guardado en SQLite y, con red, refresca
 * si la consulta tiene más de 3 h o cambió la ubicación. Tras cada evaluación reprograma los
 * avisos locales (si hay permiso).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { getRiesgo, guardarRiesgo } from '@/db/repositories/riesgo';
import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { pedirPermiso, permisoConcedido, reprogramarAvisos } from '@/services/notificacionesRiesgo';
import { consultaVigente, consultarRiesgo } from '@/services/weatherRiskService';
import type { PredioLocal } from '@/types/local';
import type { RiesgoGuardado } from '@/types/riesgo';

export interface EstadoRiesgo {
  riesgo: RiesgoGuardado | null;
  sinCoordenadas: boolean;
  cargando: boolean;
  /** Último error de consulta (lo guardado sigue visible). */
  error: string | null;
  permisoAvisos: boolean | null;
  activarAvisos: () => Promise<void>;
  refrescar: () => void;
}

export function useRiesgoClimatico(predio: PredioLocal | null): EstadoRiesgo {
  const { db } = useDatabase();
  const { isOnline } = useNetworkStatus();
  const [riesgo, setRiesgo] = useState<RiesgoGuardado | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permisoAvisos, setPermisoAvisos] = useState<boolean | null>(null);
  const [forzar, setForzar] = useState(0);
  const enCurso = useRef(false);

  const predioId = predio?.id ?? null;
  const lat = predio?.lat ?? null;
  const lng = predio?.lng ?? null;
  const nombre = predio?.nombre ?? '';

  useEffect(() => {
    permisoConcedido().then(setPermisoAvisos, () => setPermisoAvisos(false));
  }, []);

  useEffect(() => {
    let cancelado = false;
    if (predioId === null) return;
    const cargar = async () => {
      const guardado = await getRiesgo(db, predioId);
      if (cancelado) return;
      setError(null);
      setRiesgo(guardado);
      if (lat === null || lng === null || !isOnline || enCurso.current) return;
      const ahora = new Date();
      if (forzar === 0 && consultaVigente(guardado, lat, lng, ahora)) return;
      enCurso.current = true;
      setCargando(true);
      try {
        const r = await consultarRiesgo(lat, lng);
        if (cancelado) return;
        if (r.kind === 'error') {
          setError(r.mensaje);
          return;
        }
        const avisadas = await reprogramarAvisos(
          predioId,
          nombre,
          r.evaluacion.ventanas,
          guardado?.notificadas ?? [],
          ahora,
        ).catch(() => guardado?.notificadas ?? []);
        const nuevo: RiesgoGuardado = {
          predioId,
          consultadoAt: r.consultadoAt,
          latConsulta: r.latConsulta,
          lngConsulta: r.lngConsulta,
          ...r.evaluacion,
          horas: r.horas,
          notificadas: avisadas,
        };
        await guardarRiesgo(db, nuevo);
        if (!cancelado) setRiesgo(nuevo);
      } finally {
        enCurso.current = false;
        if (!cancelado) setCargando(false);
      }
    };
    cargar().catch((e: unknown) => {
      if (!cancelado) setError(e instanceof Error ? e.message : String(e));
    });
    return () => {
      cancelado = true;
    };
  }, [db, predioId, lat, lng, nombre, isOnline, forzar]);

  const activarAvisos = useCallback(async () => {
    const concedido = await pedirPermiso();
    setPermisoAvisos(concedido);
    if (!concedido || riesgo === null) return;
    const avisadas = await reprogramarAvisos(riesgo.predioId, nombre, riesgo.ventanas, riesgo.notificadas, new Date());
    const actualizado = { ...riesgo, notificadas: avisadas };
    await guardarRiesgo(db, actualizado);
    setRiesgo(actualizado);
  }, [db, nombre, riesgo]);

  const refrescar = useCallback(() => setForzar((n) => n + 1), []);

  return {
    // Al cambiar de predio, no mostrar el riesgo del anterior mientras carga el nuevo.
    riesgo: riesgo !== null && riesgo.predioId === predioId ? riesgo : null,
    sinCoordenadas: predio !== null && (lat === null || lng === null),
    cargando,
    error,
    permisoAvisos,
    activarAvisos,
    refrescar,
  };
}
