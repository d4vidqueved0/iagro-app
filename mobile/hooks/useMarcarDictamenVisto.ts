/**
 * Al abrir una observación propia con dictamen, lo marca como visto: deja de mostrarse como
 * «Dictamen nuevo» en el historial (Mejoras V3, `services/dictamenesVistos.ts`).
 */
import { useEffect } from 'react';

import { useDatabase } from '@/hooks/useDatabase';
import { marcarDictamenVisto } from '@/services/dictamenesVistos';
import { claveDictamen } from '@/services/filtroObservaciones';
import type { ObservacionLocal } from '@/types/local';

export function useMarcarDictamenVisto(obs: ObservacionLocal | null, esDueno: boolean): void {
  const { db } = useDatabase();
  const clave = obs !== null && esDueno ? claveDictamen(obs) : null;
  useEffect(() => {
    if (clave !== null) void marcarDictamenVisto(db, clave).catch(() => undefined);
  }, [db, clave]);
}
