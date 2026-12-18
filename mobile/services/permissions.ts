/**
 * Permisos explícitos en primer plano (cámara y ubicación). Nunca se pide ubicación en
 * segundo plano: está bloqueada en app.config.ts.
 */
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

export type PermisoTipo = 'camara' | 'ubicacion';

/**
 * - `sin_preguntar`: aún se puede mostrar el diálogo del sistema.
 * - `denegado`: el usuario lo rechazó, pero se puede volver a pedir.
 * - `bloqueado`: Android ya no muestra el diálogo; solo desde Ajustes.
 */
export type PermisoEstado = 'sin_preguntar' | 'concedido' | 'denegado' | 'bloqueado';

export interface RespuestaPermiso {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

export function mapearPermiso(r: RespuestaPermiso): PermisoEstado {
  if (r.granted) return 'concedido';
  if (!r.canAskAgain) return 'bloqueado';
  return r.status === 'undetermined' ? 'sin_preguntar' : 'denegado';
}

const consultar: Record<PermisoTipo, () => Promise<RespuestaPermiso>> = {
  camara: () => ImagePicker.getCameraPermissionsAsync(),
  ubicacion: () => Location.getForegroundPermissionsAsync(),
};

const solicitar: Record<PermisoTipo, () => Promise<RespuestaPermiso>> = {
  camara: () => ImagePicker.requestCameraPermissionsAsync(),
  ubicacion: () => Location.requestForegroundPermissionsAsync(),
};

export async function consultarPermiso(tipo: PermisoTipo): Promise<PermisoEstado> {
  return mapearPermiso(await consultar[tipo]());
}

export async function solicitarPermiso(tipo: PermisoTipo): Promise<PermisoEstado> {
  return mapearPermiso(await solicitar[tipo]());
}

export const TEXTO_PERMISO: Record<PermisoTipo, { motivo: string; bloqueado: string }> = {
  camara: {
    motivo: 'La cámara se usa solo para fotografiar hojas de trigo como evidencia de campo.',
    bloqueado:
      'El permiso de cámara está desactivado. Actívalo en Ajustes para adjuntar fotos. ' +
      'Puedes guardar la observación solo con notas.',
  },
  ubicacion: {
    motivo: 'La ubicación se usa solo mientras la app está abierta, para georreferenciar el registro.',
    bloqueado:
      'El permiso de ubicación está desactivado. Actívalo en Ajustes para registrar coordenadas. ' +
      'Puedes guardar sin ubicación.',
  },
};
