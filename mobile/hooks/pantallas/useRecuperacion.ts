/**
 * Lógica de `app/(auth)/recuperar.tsx`. La recuperación de contraseña tiene dos pasos y requiere red.
 * 1. `correo`: `resetPasswordForEmail` envía el código (6 a 10 dígitos según Supabase).
 * 2. `codigo`: `verifyOtp` (tipo `recovery`) y luego `updateUser({ password })`. Si el código ya
 *    se verificó y solo falló el cambio, el reintento repite únicamente `updateUser`.
 * Al salir de la pantalla sin terminar, se cancela la recuperación (cierra la sesión del código).
 */
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useToast } from '@/hooks/useToast';
import { EMAIL_PATTERN, MIN_PASSWORD_LENGTH } from '@/services/authErrors';
import { codigoValido, normalizarCodigo } from '@/services/recuperacion';

export type PasoRecuperacion = 'correo' | 'codigo';
type Accion = 'enviar' | 'reenviar' | 'cambiar';

export const AVISO_SIN_RED_RECUPERACION = 'La recuperación de contraseña requiere conexión a internet.';

export function useRecuperacion() {
  const { solicitarRecuperacion, verificarCodigoRecuperacion, cambiarContrasenaRecuperada, cancelarRecuperacion } =
    useAuth();
  const { isOffline } = useNetworkStatus();
  const toast = useToast();
  const router = useRouter();

  const [paso, setPaso] = useState<PasoRecuperacion>('correo');
  const [email, setEmailEstado] = useState('');
  const [codigo, setCodigoEstado] = useState('');
  const [password, setPasswordEstado] = useState('');
  const [verificado, setVerificado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState<Accion | null>(null);
  const ocupado = useRef(false);

  // Salir sin terminar (atrás o «Volver al inicio de sesión»): no dejar la sesión del código abierta.
  useEffect(() => () => void cancelarRecuperacion(), [cancelarRecuperacion]);

  const correr = useCallback(async (accion: Accion, fn: () => Promise<void>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    setEnCurso(accion);
    setError(null);
    try {
      await fn();
    } finally {
      ocupado.current = false;
      setEnCurso(null);
    }
  }, []);

  const enviarCodigo = (accion: 'enviar' | 'reenviar') =>
    correr(accion, async () => {
      if (!EMAIL_PATTERN.test(email.trim())) {
        setError('Ingresa un correo válido.');
        return;
      }
      const r = await solicitarRecuperacion(email);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      setPaso('codigo');
      toast.info(`Enviamos un código a ${email.trim()}.`);
    });

  const cambiar = () =>
    correr('cambiar', async () => {
      if (!verificado && !codigoValido(codigo)) {
        setError('Ingresa el código completo que recibiste por correo.');
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
        return;
      }
      if (!verificado) {
        const v = await verificarCodigoRecuperacion(email, codigo);
        if (!v.ok) {
          setError(v.message);
          return;
        }
        setVerificado(true);
      }
      const r = await cambiarContrasenaRecuperada(password);
      if (!r.ok) {
        setError(r.message);
        return;
      }
      toast.exito('Contraseña actualizada.');
      // Con la sesión liberada, el guardia de navegación lleva a la app; si el dispositivo
      // bloquea el cambio de usuario, el login muestra el aviso.
      router.replace('/login');
    });

  const usarOtroCorreo = useCallback(async () => {
    await cancelarRecuperacion();
    setPaso('correo');
    setCodigoEstado('');
    setPasswordEstado('');
    setVerificado(false);
    setError(null);
  }, [cancelarRecuperacion]);

  const limpiarError = <T,>(fijar: (v: T) => void) => (v: T) => {
    fijar(v);
    setError(null);
  };

  return {
    paso,
    email,
    setEmail: limpiarError(setEmailEstado),
    codigo,
    setCodigo: limpiarError((v: string) => setCodigoEstado(normalizarCodigo(v))),
    password,
    setPassword: limpiarError(setPasswordEstado),
    verificado,
    error,
    enCurso,
    isOffline,
    enviarCodigo,
    cambiar,
    usarOtroCorreo,
  };
}
