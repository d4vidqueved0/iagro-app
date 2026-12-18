/**
 * Datos de la pestaña Observaciones (Mejoras V3): historial con subparcela y clase IA, filtros
 * (texto y estado), agrupado por mes y los dictámenes que el dueño aún no abrió.
 */
import { useCallback, useMemo, useState } from 'react';

import { listHistorialObservaciones, type ObservacionHistorial } from '@/db/repositories/pestanas';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { leerDictamenesVistos } from '@/services/dictamenesVistos';
import {
  agruparPorMes,
  claveDictamen,
  filtrarObservaciones,
  type FilaHistorial,
  type FiltroEstadoObservacion,
} from '@/services/filtroObservaciones';

interface Historial {
  lista: ObservacionHistorial[];
  /**
   * Ids de observaciones propias con un dictamen que el dueño aún no abrió. Arreglo, no `Set`:
   * `useLocalQuery` compara con `JSON.stringify` y un `Set` se serializa como `{}`.
   */
  dictamenNuevo: string[];
}

export function useHistorialObservaciones() {
  const { db } = useDatabase();
  const userId = useUserId();
  const { version } = useSync();

  const query = useCallback(async (): Promise<Historial> => {
    void version;
    const lista = await listHistorialObservaciones(db, userId);
    // Solo las del propio usuario: el agrónomo no recibe dictámenes.
    const propias = lista.flatMap((o) => {
      const clave = o.user_id === userId ? claveDictamen(o) : null;
      return clave === null ? [] : [{ id: o.id, clave }];
    });
    const vistos = await leerDictamenesVistos(
      db,
      propias.map((p) => p.clave),
    );
    return { lista, dictamenNuevo: propias.filter((p) => !vistos.has(p.clave)).map((p) => p.id) };
  }, [db, userId, version]);
  const { state, reload } = useLocalQuery(query);

  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<FiltroEstadoObservacion>('todas');
  const datos = state.status === 'ready' ? state.data : null;
  const filas = useMemo((): FilaHistorial[] | null => {
    if (datos === null) return null;
    return agruparPorMes(filtrarObservaciones(datos.lista, { texto, estado }));
  }, [datos, texto, estado]);

  const dictamenNuevo = useMemo(() => new Set(datos?.dictamenNuevo ?? []), [datos]);

  return {
    state,
    reload,
    filas,
    total: datos?.lista.length ?? 0,
    dictamenNuevo,
    texto,
    setTexto,
    estado,
    setEstado,
    limpiar: () => {
      setTexto('');
      setEstado('todas');
    },
  };
}
