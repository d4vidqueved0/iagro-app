/**
 * Estado de la recuperación de contraseña dentro de `AuthProvider`.
 *
 * `verifyOtp` abre una sesión. Si el guardia de navegación (`Stack.Protected` en
 * `app/_layout.tsx`) la viera, sacaría al usuario a la app antes de cambiar la contraseña. Mientras
 * `recuperando` es `true`, `useAuth` no da la sesión por iniciada. Solo `cambiar` la libera; si
 * el usuario abandona, `cancelar` cierra la sesión local.
 */
import { useCallback, useMemo, useRef, useState } from 'react';

import {
  cambiarContrasena,
  solicitarCodigo,
  verificarCodigo,
  type ClienteAuthRecuperacion,
  type ResultadoRecuperacion,
} from '@/services/recuperacion';

export interface SesionRecuperacion {
  recuperando: boolean;
  solicitarRecuperacion: (email: string) => Promise<ResultadoRecuperacion>;
  verificarCodigoRecuperacion: (email: string, codigo: string) => Promise<ResultadoRecuperacion>;
  cambiarContrasenaRecuperada: (password: string) => Promise<ResultadoRecuperacion>;
  /** Sin efecto si no hay una recuperación en curso (p. ej. tras cambiar la contraseña). */
  cancelarRecuperacion: () => Promise<void>;
}

export function useSesionRecuperacion(
  obtenerAuth: () => ClienteAuthRecuperacion,
  cerrarSesionLocal: () => Promise<unknown>,
): SesionRecuperacion {
  const [recuperando, setRecuperando] = useState(false);
  // El ref evita cierres con estado viejo (la limpieza al desmontar la pantalla).
  const enCurso = useRef(false);
  // Cambia al cancelar: una verificación que termine después ya no debe dejar la sesión abierta.
  const intento = useRef(0);
  const verificando = useRef(false);

  const marcar = useCallback((valor: boolean) => {
    enCurso.current = valor;
    setRecuperando(valor);
  }, []);

  const solicitarRecuperacion = useCallback(
    (email: string) => solicitarCodigo(obtenerAuth(), email),
    [obtenerAuth],
  );

  const verificarCodigoRecuperacion = useCallback(
    async (email: string, codigo: string): Promise<ResultadoRecuperacion> => {
      const mio = ++intento.current;
      marcar(true); // Antes de verifyOtp: la sesión nueva nace en pausa.
      verificando.current = true;
      const r = await verificarCodigo(obtenerAuth(), email, codigo).finally(() => {
        verificando.current = false;
      });
      if (mio !== intento.current) {
        // Cancelada mientras se verificaba: se cierra la sesión antes de quitar la pausa.
        if (r.ok) await cerrarSesionLocal().catch(() => undefined);
        marcar(false);
        return { ok: false, message: 'Se canceló la recuperación.' };
      }
      if (!r.ok) marcar(false);
      return r;
    },
    [obtenerAuth, cerrarSesionLocal, marcar],
  );

  const cambiarContrasenaRecuperada = useCallback(
    async (password: string): Promise<ResultadoRecuperacion> => {
      const r = await cambiarContrasena(obtenerAuth(), password);
      // Con error, la sesión sigue en pausa para reintentar solo este paso.
      if (r.ok) marcar(false);
      return r;
    },
    [obtenerAuth, marcar],
  );

  const cancelarRecuperacion = useCallback(async (): Promise<void> => {
    intento.current += 1;
    // Con una verificación en vuelo, ella misma cierra la sesión al terminar.
    if (!enCurso.current || verificando.current) return;
    // Primero se cierra la sesión: quitar la pausa antes dejaría entrar a la app.
    await cerrarSesionLocal().catch(() => undefined);
    marcar(false);
  }, [cerrarSesionLocal, marcar]);

  return useMemo(
    () => ({
      recuperando,
      solicitarRecuperacion,
      verificarCodigoRecuperacion,
      cambiarContrasenaRecuperada,
      cancelarRecuperacion,
    }),
    [recuperando, solicitarRecuperacion, verificarCodigoRecuperacion, cambiarContrasenaRecuperada, cancelarRecuperacion],
  );
}
