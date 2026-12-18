/**
 * Confirmación + borrado offline compartido por las pantallas (SPEC R1).
 * Tras confirmar la transacción local se eliminan los archivos cifrados de las fotos; si
 * alguno falla, el barrido de huérfanos al iniciar la app (useLimpiezaArchivos) lo retira.
 */
import { useState } from 'react';

import { useConfirm } from '@/components/ui/confirm-dialog';
import type { ResultadoBorrado } from '@/db/repositories/borrado';
import type { TxDatabase } from '@/db/transaction';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable } from '@/lib/mensajes';
import { eliminarEvidencia } from '@/services/photoStorage';

export interface OpcionesEliminar {
  titulo: string;
  mensaje: string;
  borrar: (db: TxDatabase, userId: string) => Promise<ResultadoBorrado>;
  /** Navegación tras borrar (la pantalla actual ya no tiene registro que mostrar). */
  alTerminar: () => void;
}

export const AVISO_SIN_DESHACER =
  'Se elimina en este dispositivo y, al sincronizar, también en el servidor. No se puede deshacer.';

export function useEliminar() {
  const { db } = useDatabase();
  const userId = useUserId();
  const { solicitar } = useSync();
  const [eliminando, setEliminando] = useState(false);
  const toast = useToast();
  const confirmar = useConfirm();

  const ejecutar = async (opciones: OpcionesEliminar): Promise<void> => {
    setEliminando(true);
    try {
      const { rutasLocales } = await opciones.borrar(db, userId);
      for (const ruta of rutasLocales) {
        try {
          eliminarEvidencia(ruta);
        } catch (error) {
          console.warn('No se pudo eliminar un archivo cifrado; se limpiará al reiniciar', error);
        }
      }
      solicitar();
      opciones.alTerminar();
    } catch (error) {
      setEliminando(false);
      console.warn('No se pudo eliminar', error);
      toast.error(mensajeAmigable(error, 'eliminar'));
    }
  };

  const confirmarYEliminar = (opciones: OpcionesEliminar): void => {
    void confirmar({
      titulo: opciones.titulo,
      descripcion: `${opciones.mensaje}\n\n${AVISO_SIN_DESHACER}`,
      confirmar: 'Eliminar',
      variante: 'destructive',
    }).then((ok) => {
      if (ok) void ejecutar(opciones);
    });
  };

  return { eliminando, confirmarYEliminar };
}
