/**
 * Sesión de Supabase Auth (email + contraseña) persistida en SecureStore.
 *
 * Offline: la sesión se restaura desde SecureStore sin red. Si el refresco del token
 * falla por falta de conexión, supabase-js conserva la sesión; solo un `SIGNED_OUT`
 * real devuelve al usuario al login.
 */
import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useDatabase, useDatabaseContext } from '@/hooks/useDatabase';
import { useSesionRecuperacion, type SesionRecuperacion } from '@/hooks/useSesionRecuperacion';
import { mensajeErrorAuth, resultadoCierreLocal } from '@/services/authErrors';
import { canSignOut, ensureOwner } from '@/services/ownership';
import { getSupabase } from '@/services/supabase';

export type AuthResult = { ok: true; needsConfirmation?: boolean } | { ok: false; message: string };

/** Datos de contacto del registro (IAgro). */
export interface DatosRegistro {
  nombre_visible: string;
  telefono: string | null;
}

type RecuperacionAuth = Omit<SesionRecuperacion, 'recuperando'>;

interface AuthContextValue extends RecuperacionAuth {
  session: Session | null;
  userId: string | null;
  isSignedIn: boolean;
  isLoading: boolean;
  /** Aviso persistente para mostrar en la pantalla de login (p. ej. cambio de usuario bloqueado). */
  notice: string | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  /** `datos` viaja en `raw_user_meta_data`; el trigger `crear_perfil` lo copia a `perfiles`. */
  signUp: (email: string, password: string, datos?: DatosRegistro) => Promise<AuthResult>;
  signOut: () => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { db } = useDatabase();
  const { reset } = useDatabaseContext();
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);
  /** Usuario cuya propiedad sobre la base local ya fue verificada. */
  const [ownerCheckedFor, setOwnerCheckedFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Falta de `.env` u otra configuración inválida: se informa en el login.
  const [configError] = useState<string | null>(() => {
    try {
      getSupabase();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });

  useEffect(() => {
    if (configError !== null) return undefined;
    const { data } = getSupabase().auth.onAuthStateChange((_event, next) => {
      // No llamar funciones async de Supabase dentro de este callback (bloqueo interno).
      setSession(next);
      setInitializing(false);
    });
    return () => data.subscription.unsubscribe();
  }, [configError]);

  const obtenerAuth = useCallback(() => getSupabase().auth, []);
  const cerrarSesionLocal = useCallback(() => getSupabase().auth.signOut({ scope: 'local' }), []);
  const {
    recuperando,
    solicitarRecuperacion,
    verificarCodigoRecuperacion,
    cambiarContrasenaRecuperada,
    cancelarRecuperacion,
  } = useSesionRecuperacion(obtenerAuth, cerrarSesionLocal);

  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (userId === null) return undefined;
    let cancelled = false;
    ensureOwner(db, userId, reset)
      .then(async (result) => {
        if (cancelled) return;
        if (result.kind === 'blocked') {
          setNotice(
            `Este dispositivo tiene ${result.pendientes} registro(s) sin sincronizar de otro usuario. ` +
              'Inicia sesión con esa cuenta y sincroniza antes de cambiar de usuario.',
          );
          await getSupabase().auth.signOut({ scope: 'local' });
          return;
        }
        setNotice(null);
        setOwnerCheckedFor(userId);
      })
      .catch(async (error: unknown) => {
        if (cancelled) return;
        setNotice(`No se pudo preparar la base local: ${mensajeErrorAuth(error)}`);
        await getSupabase().auth.signOut({ scope: 'local' });
      });
    return () => {
      cancelled = true;
    };
  }, [db, userId, reset]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password });
      return error ? { ok: false, message: mensajeErrorAuth(error) } : { ok: true };
    } catch (error) {
      return { ok: false, message: mensajeErrorAuth(error) };
    }
  }, []);

  const signUp = useCallback(async (email: string, password: string, datos?: DatosRegistro): Promise<AuthResult> => {
    try {
      const { data, error } = await getSupabase().auth.signUp({
        email: email.trim(),
        password,
        ...(datos !== undefined && {
          options: { data: { nombre_visible: datos.nombre_visible, telefono: datos.telefono } },
        }),
      });
      if (error) return { ok: false, message: mensajeErrorAuth(error) };
      // Sin sesión = el proyecto exige confirmar el correo.
      return { ok: true, needsConfirmation: data.session === null };
    } catch (error) {
      return { ok: false, message: mensajeErrorAuth(error) };
    }
  }, []);

  const signOut = useCallback(async (): Promise<AuthResult> => {
    const check = await canSignOut(db);
    if (!check.allowed) {
      return {
        ok: false,
        message:
          `Hay ${check.pendientes} registro(s) sin sincronizar. ` +
          'Sincroniza con conexión antes de cerrar sesión para no perder datos.',
      };
    }
    // `scope: 'local'` elimina la sesión del dispositivo aunque no haya red.
    const { error } = await getSupabase().auth.signOut({ scope: 'local' });
    return resultadoCierreLocal(error);
  }, [db]);

  const ownerOk = userId !== null && ownerCheckedFor === userId;
  // Recuperación en curso: la sesión que abre el código no entra a la app ni muestra la carga
  // (desmontaría la pantalla) hasta que se cambia la contraseña (`useSesionRecuperacion`).
  const isSignedIn = session !== null && ownerOk && !recuperando;
  const isLoading = configError === null && (initializing || (session !== null && !ownerOk && !recuperando));
  const visibleNotice = configError ?? notice;

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      userId,
      isSignedIn,
      isLoading,
      notice: visibleNotice,
      signIn,
      signUp,
      signOut,
      solicitarRecuperacion,
      verificarCodigoRecuperacion,
      cambiarContrasenaRecuperada,
      cancelarRecuperacion,
    }),
    [
      session,
      userId,
      isSignedIn,
      isLoading,
      visibleNotice,
      signIn,
      signUp,
      signOut,
      solicitarRecuperacion,
      verificarCodigoRecuperacion,
      cambiarContrasenaRecuperada,
      cancelarRecuperacion,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (ctx === null) {
    throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
  }
  return ctx;
}

/** Id del usuario autenticado; solo en pantallas protegidas. */
export function useUserId(): string {
  const { userId } = useAuth();
  if (userId === null) throw new Error('No hay sesión activa.');
  return userId;
}
