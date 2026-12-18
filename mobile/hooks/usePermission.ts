/**
 * Estado de un permiso en primer plano. Se vuelve a consultar al regresar a la app
 * (p. ej. después de activarlo en Ajustes).
 */
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import {
  consultarPermiso,
  solicitarPermiso,
  type PermisoEstado,
  type PermisoTipo,
} from '@/services/permissions';

export function usePermission(tipo: PermisoTipo): {
  estado: PermisoEstado | null;
  /** Pide el permiso si hace falta; devuelve `true` si quedó concedido. */
  asegurar: () => Promise<boolean>;
} {
  const [estado, setEstado] = useState<PermisoEstado | null>(null);

  useEffect(() => {
    let activo = true;
    const refrescar = (): void => {
      consultarPermiso(tipo)
        .then((e) => {
          if (activo) setEstado(e);
        })
        .catch(() => undefined);
    };
    refrescar();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refrescar();
    });
    return () => {
      activo = false;
      sub.remove();
    };
  }, [tipo]);

  const asegurar = useCallback(async () => {
    const actual = await consultarPermiso(tipo);
    if (actual === 'concedido') {
      setEstado(actual);
      return true;
    }
    if (actual === 'bloqueado') {
      setEstado(actual);
      return false;
    }
    const nuevo = await solicitarPermiso(tipo);
    setEstado(nuevo);
    return nuevo === 'concedido';
  }, [tipo]);

  return { estado, asegurar };
}
