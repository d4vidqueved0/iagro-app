import { useCallback } from 'react';

import { getPerfil } from '@/db/repositories/bandeja';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import type { PerfilLocal, RolUsuario } from '@/types/fase8';

/**
 * Perfil local del usuario (réplica de `perfiles`): rol global `agricultor` | `agronomo` | `admin`.
 * Se refresca tras cada sincronización. `null` mientras carga o si aún no se descargó.
 */
export function usePerfil(): PerfilLocal | null {
  return usePerfilPropio().perfil;
}

/** Igual que `usePerfil`, con `recargar` para reflejar al instante un cambio confirmado (Cuenta). */
export function usePerfilPropio(): { perfil: PerfilLocal | null; recargar: () => void; rol: RolGlobal } {
  const { db } = useDatabase();
  const userId = useUserId();
  const { version, sincronizandoInicial } = useSync();
  const query = useCallback(async () => {
    void version;
    return getPerfil(db, userId);
  }, [db, userId, version]);
  const { state, reload } = useLocalQuery(query);
  const perfil = state.status === 'ready' ? state.data : null;
  return { perfil, recargar: reload, rol: rolGlobal(state.status, perfil, sincronizandoInicial) };
}

/** Rol global, o `'cargando'` mientras aún no se sabe (para no mostrar la interfaz de otro rol). */
export type RolGlobal = RolUsuario | 'cargando';

/**
 * - Lectura local en curso → `'cargando'`.
 * - Sin perfil local durante la primera sincronización tras iniciar sesión → `'cargando'` (un
 *   agrónomo o admin recién autenticado aún no tiene su fila en SQLite).
 * - Sin perfil cuando esa sincronización ya terminó (o falló la lectura) → `'agricultor'`, el rol por
 *   defecto del servidor, para que un fallo de descarga no deje la app bloqueada.
 */
export function rolGlobal(
  estado: 'loading' | 'ready' | 'error',
  perfil: PerfilLocal | null,
  sincronizandoInicial: boolean,
): RolGlobal {
  if (perfil !== null) return perfil.rol;
  if (estado === 'loading') return 'cargando';
  if (estado === 'ready' && sincronizandoInicial) return 'cargando';
  return 'agricultor';
}

export function useRolGlobal(): RolGlobal {
  return usePerfilPropio().rol;
}

export function useEsAgronomo(): boolean {
  return useRolGlobal() === 'agronomo';
}

/** Administrador: aprueba o rechaza las solicitudes de agrónomo (CLAUDE.md §5.8). */
export function useEsAdmin(): boolean {
  return useRolGlobal() === 'admin';
}
