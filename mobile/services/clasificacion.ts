/** Reglas puras de la clasificación orientativa (sin dependencias nativas). */
import type { ErrorClasificacion } from '@/types/inferencia';
import type { FotografiaLocal } from '@/types/local';

export type EstadoClasificacion =
  | { fase: 'enviando' }
  /** Esperando turno: las fotos se clasifican de a una (el servidor atiende una a la vez). */
  | { fase: 'en_cola' }
  /** El servidor respondió y se guardó; si la recarga no la muestra, se ofrece reintentar. */
  | { fase: 'guardada' }
  | { fase: 'error'; tipo: ErrorClasificacion; mensaje: string; fotoNoApta?: boolean };

export type Disponibilidad = 'lista' | 'sin_sincronizar' | 'sin_conexion';

/** Solo se puede clasificar una foto cuyo binario ya está en Storage y con conexión. */
export function disponibilidad(
  foto: Pick<FotografiaLocal, 'sync_status' | 'storage_path'>,
  isOnline: boolean,
): Disponibilidad {
  if (foto.sync_status !== 'synced' || foto.storage_path === null) return 'sin_sincronizar';
  return isOnline ? 'lista' : 'sin_conexion';
}
