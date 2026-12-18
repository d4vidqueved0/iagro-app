/**
 * Ejecutor de una sola instancia: nunca corren dos sincronizaciones a la vez. Si se pide
 * otra durante una en curso, se ejecuta una vez más al terminar (cubre registros nuevos).
 *
 * Dos modos (QA 2026-12): `completa` (periódica, al abrir o volver a primer plano y manual:
 * reconcilia borrados remotos) y `rapida` (señales Realtime y tras guardar: sube la cola y
 * descarga lo nuevo, sin reconciliar). Si durante una se pide otra, la repetición usa el modo
 * más completo de los pedidos.
 */
import { syncAll } from '@/services/sync/engine';
import type { ResumenSync, SyncDeps } from '@/services/sync/types';

export type ModoSync = 'completa' | 'rapida';

export function crearRunner(obtenerDeps: (modo: ModoSync) => SyncDeps) {
  let enCurso: Promise<ResumenSync> | null = null;
  let repetir: ModoSync | null = null;

  const ciclo = async (modo: ModoSync): Promise<ResumenSync> => {
    let resumen = await syncAll(obtenerDeps(modo));
    while (repetir !== null && resumen.interrumpida === null) {
      const siguiente = repetir;
      repetir = null;
      resumen = await syncAll(obtenerDeps(siguiente));
    }
    repetir = null;
    return resumen;
  };

  return {
    ejecutar(modo: ModoSync = 'completa'): Promise<ResumenSync> {
      if (enCurso !== null) {
        repetir = repetir === 'completa' || modo === 'completa' ? 'completa' : 'rapida';
        return enCurso;
      }
      enCurso = ciclo(modo).finally(() => {
        enCurso = null;
      });
      return enCurso;
    },
    get ocupado(): boolean {
      return enCurso !== null;
    },
  };
}
