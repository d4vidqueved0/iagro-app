/**
 * Alerta de roya amarilla a predios cercanos desde el detalle de una observación (agrónomo
 * asignado). Lee la alerta local vigente y el error de la cola, y emite o anula offline.
 */
import { useCallback, useState } from 'react';

import { alertaDeObservacion, anularAlertaLocal, emitirAlertaLocal } from '@/db/repositories/alertaRoya';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useOperacionRevision } from '@/hooks/useOperacionRevision';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import type { RadioAlertaKm } from '@/types/alertaRoya';

export function useAlertaRoya(observacionId: string) {
  const { db } = useDatabase();
  const { version } = useSync();
  const toast = useToast();
  const operacion = useOperacionRevision();
  const [recarga, setRecarga] = useState(0);

  const query = useCallback(async () => {
    void version;
    void recarga;
    const alerta = await alertaDeObservacion(db, observacionId);
    const cola =
      alerta === null
        ? null
        : await db.getFirstAsync<{ ultimo_error: string | null }>(
            `SELECT ultimo_error FROM sync_queue WHERE entidad IN ('alertas_roya', 'anulaciones_alerta')
               AND entidad_id = ? AND estado = 'error' LIMIT 1;`,
            alerta.id,
          );
    return { alerta, errorCola: cola?.ultimo_error ?? null };
  }, [db, observacionId, version, recarga]);
  const { state } = useLocalQuery(query);
  const datos = state.status === 'ready' ? state.data : null;

  const emitir = async (radio: RadioAlertaKm): Promise<void> => {
    if (await operacion.ejecutar((tx, uid) => emitirAlertaLocal(tx, uid, observacionId, radio))) {
      toast.exito(`Alerta guardada (radio ${radio} km). Se enviará al sincronizar.`);
      setRecarga((n) => n + 1);
    }
  };

  const anular = async (): Promise<void> => {
    const id = datos?.alerta?.id;
    if (id === undefined) return;
    if (await operacion.ejecutar((tx, uid) => anularAlertaLocal(tx, uid, id))) {
      toast.exito('Alerta anulada.');
      setRecarga((n) => n + 1);
    }
  };

  return {
    alerta: datos?.alerta ?? null,
    errorCola: datos?.errorCola ?? null,
    cargando: datos === null,
    guardando: operacion.guardando,
    error: operacion.error,
    emitir,
    anular,
  };
}
