/**
 * Lógica del detalle de una observación (`observaciones/[id]`), movida SIN cambios desde la
 * pantalla (CLAUDE.md §5.10): misma consulta local (recarga tras cada sincronización y tras
 * guardar una predicción o un dictamen), descarga de fotos de predios asignados, clasificación
 * orientativa, dictamen local y borrado. Además lee (solo lectura, repositorios existentes) el
 * nombre del predio y de la subparcela para la cabecera.
 */
import { useCallback, useState } from 'react';

import { dictamenPendiente, nombreProfesional } from '@/db/repositories/bandeja';
import { deleteObservacion } from '@/db/repositories/borrado';
import { getObservacion, listFotografiasDeObservacion } from '@/db/repositories/observaciones';
import { getPredio } from '@/db/repositories/predios';
import { listPrediccionesDeObservacion, ultimaPorFoto } from '@/db/repositories/predicciones';
import { dictaminarLocal } from '@/db/repositories/revision';
import { getSubparcela } from '@/db/repositories/subparcelas';
import { listTratamientosDeObservacion } from '@/db/repositories/tratamientos';
import { useUserId } from '@/hooks/useAuth';
import { useClasificacion } from '@/hooks/useClasificacion';
import { useDatabase } from '@/hooks/useDatabase';
import { useEliminar } from '@/hooks/useEliminar';
import { useFotosRemotas } from '@/hooks/useFotosRemotas';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useOperacionRevision } from '@/hooks/useOperacionRevision';
import { useRolPredio } from '@/hooks/useRolPredio';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { ETIQUETA_REVISION, type EstadoDictamen } from '@/types/fase8';

export function useDetalleObservacion(id: string, alEliminar: () => void) {
  const { db } = useDatabase();
  const userId = useUserId();
  const { version } = useSync();
  const toast = useToast();
  const [recarga, setRecarga] = useState(0);
  const recargar = useCallback(() => setRecarga((n) => n + 1), []);
  const { estados, clasificar, isOnline } = useClasificacion(recargar);
  const { eliminando, confirmarYEliminar } = useEliminar();
  const revision = useOperacionRevision();

  const query = useCallback(async () => {
    void version; // Recarga estado y clima tras cada sincronización…
    void recarga; // …y tras guardar una predicción o un dictamen.
    const obs = await getObservacion(db, userId, id);
    if (obs === null) return null;
    const [fotos, predicciones, tratamientos, pendiente, revisor, predio, subparcela] = await Promise.all([
      listFotografiasDeObservacion(db, obs.id),
      listPrediccionesDeObservacion(db, obs.id),
      listTratamientosDeObservacion(db, userId, obs.id),
      dictamenPendiente(db, obs.id),
      nombreProfesional(db, obs.predio_id, obs.revisado_por),
      getPredio(db, userId, obs.predio_id),
      obs.subparcela_id !== null ? getSubparcela(db, userId, obs.subparcela_id) : Promise.resolve(null),
    ]);
    return {
      obs,
      fotos,
      predicciones: ultimaPorFoto(predicciones),
      tratamientos,
      pendiente,
      revisor,
      predioNombre: predio?.nombre ?? null,
      subparcelaNombre: subparcela?.nombre ?? null,
      subparcela:
        subparcela !== null
          ? { nombre: subparcela.nombre, area_hectareas: subparcela.area_hectareas, fecha_siembra: subparcela.fecha_siembra }
          : null,
    };
  }, [db, userId, id, version, recarga]);
  const { state, reload } = useLocalQuery(query);
  const datos = state.status === 'ready' ? state.data : null;
  const rol = useRolPredio(datos?.obs.predio_id ?? null);
  // Predios asignados: las fotos llegan al abrir la observación (con conexión, de a una).
  useFotosRemotas(datos?.fotos ?? null, recargar);

  /** `true` si quedó guardado (el formulario se cierra). */
  const dictaminar = async (estado: EstadoDictamen, comentario: string | null): Promise<boolean> => {
    if (datos === null) return false;
    const obsId = datos.obs.id;
    if (await revision.ejecutar((tx, uid) => dictaminarLocal(tx, uid, obsId, estado, comentario))) {
      toast.exito(`Dictamen guardado: ${ETIQUETA_REVISION[estado]}. Se enviará al sincronizar.`);
      recargar();
      return true;
    }
    return false;
  };

  const eliminar = (): void => {
    if (datos === null) return;
    const obsId = datos.obs.id;
    void confirmarYEliminar({
      titulo: '¿Eliminar esta observación?',
      mensaje:
        'Se eliminarán sus fotos y resultados de clasificación. Los tratamientos ' +
        'vinculados se conservan, sin observación asociada.',
      borrar: (tx, uid) => deleteObservacion(tx, uid, obsId),
      alTerminar: alEliminar,
    });
  };

  return {
    state,
    reload,
    rol,
    esDueno: rol === 'dueno',
    esAgronomo: rol === 'agronomo',
    clasificacion: { estados, clasificar, isOnline },
    revision,
    dictaminar,
    eliminando,
    eliminar,
  };
}
