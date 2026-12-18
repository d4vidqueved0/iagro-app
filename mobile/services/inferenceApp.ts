/** Cliente de inferencia de la app: URL pública de config + access token de Supabase. */
import { getConfig, permiteRedLocal, problemaUrlInferencia } from '@/services/config';
import { crearDespertador } from '@/services/despertarServidor';
import { crearClienteInferencia, type Clasificador } from '@/services/inference';
import { getSupabase } from '@/services/supabase';
import { crearRevisionApi, type RevisionApi } from '@/services/sync/revisionApi';

const MARGEN_EXPIRACION_S = 60;

/** Access token vigente de Supabase; con `forzarRefresco` renueva la sesión. */
export async function obtenerToken(forzarRefresco: boolean): Promise<string | null> {
  const supabase = getSupabase();
  if (!forzarRefresco) {
    const { data } = await supabase.auth.getSession();
    const sesion = data.session;
    if (sesion !== null && (sesion.expires_at ?? 0) - Date.now() / 1000 > MARGEN_EXPIRACION_S) {
      return sesion.access_token;
    }
  }
  const { data, error } = await supabase.auth.refreshSession();
  return error === null ? (data.session?.access_token ?? null) : null;
}

/** Cliente de revisión profesional (Fase 8): misma API FastAPI y misma sesión. */
export function crearRevisionApiApp(): RevisionApi {
  const baseUrl = getConfig().inferenceApiUrl;
  return crearRevisionApi({
    baseUrl,
    obtenerToken,
    fetch: (input, init) => fetch(input, init),
    problemaConfig: problemaUrlInferencia(baseUrl, !__DEV__, permiteRedLocal()),
  });
}

let despertador: (() => boolean) | null = null;

/** Despierta el backend (Render duerme tras 15 min); como máximo una vez cada 10 min. */
export function despertarServidorApp(): void {
  if (despertador === null) {
    const baseUrl = getConfig().inferenceApiUrl;
    despertador = crearDespertador({
      baseUrl,
      fetch: (url, init) => fetch(url, init),
      problemaConfig: problemaUrlInferencia(baseUrl, !__DEV__, permiteRedLocal()),
    });
  }
  despertador();
}

export function crearClasificadorApp(): Clasificador {
  const baseUrl = getConfig().inferenceApiUrl;
  return crearClienteInferencia({
    baseUrl,
    obtenerToken,
    fetch: (input, init) => fetch(input, init),
    // En release no hay Metro ni `adb reverse`: exige https pública, o una IP de la LAN si se permite.
    problemaConfig: problemaUrlInferencia(baseUrl, !__DEV__, permiteRedLocal()),
  });
}
