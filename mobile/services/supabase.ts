/**
 * Cliente Supabase del móvil (solo anon key; NUNCA service_role — CLAUDE.md §5.4).
 * La sesión se persiste en SecureStore troceado (ver `secureStorage.ts`).
 */
import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, type AppStateStatus } from 'react-native';

import { getConfig } from '@/services/config';
import { chunkedSecureStorage } from '@/services/secureStorage';
import type { Database } from '@/types/supabase';

export type AppSupabaseClient = SupabaseClient<Database>;

let client: AppSupabaseClient | null = null;

/** Crea el cliente bajo demanda para que la falta de `.env` no rompa la importación. */
export function getSupabase(): AppSupabaseClient {
  if (client === null) {
    const { supabaseUrl, supabaseAnonKey } = getConfig();
    client = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: chunkedSecureStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    registerAutoRefresh(client);
  }
  return client;
}

/** El refresco automático solo corre con la app en primer plano (recomendación de Supabase para RN). */
function registerAutoRefresh(supabase: AppSupabaseClient): void {
  const apply = (state: AppStateStatus): void => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  };
  if (AppState.currentState === 'active') apply('active');
  AppState.addEventListener('change', apply);
}
