/**
 * Configuración pública del cliente móvil.
 *
 * Solo variables `EXPO_PUBLIC_*` (se incrustan en el bundle). NUNCA incluir aquí
 * `SUPABASE_SERVICE_ROLE_KEY` ni otros secretos de servidor (CLAUDE.md §5.4).
 */
export interface AppConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  inferenceApiUrl: string;
}

// Expo solo sustituye accesos estáticos `process.env.EXPO_PUBLIC_*`; no usar acceso dinámico.
const rawEnv = {
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_INFERENCE_API_URL: process.env.EXPO_PUBLIC_INFERENCE_API_URL,
  EXPO_PUBLIC_PERMITIR_RED_LOCAL: process.env.EXPO_PUBLIC_PERMITIR_RED_LOCAL,
} as const;

type EnvKey = keyof typeof rawEnv;

function required(key: EnvKey): string {
  const value = rawEnv[key];
  if (value === undefined || value.trim() === '') {
    throw new Error(`Falta la variable de entorno ${key}. Revisa mobile/.env.production (ver .env.production.example).`);
  }
  return value.trim();
}

const HOST_LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/;
const HOST_RED_PRIVADA = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

/**
 * Build de prueba en red local: `EXPO_PUBLIC_PERMITIR_RED_LOCAL=true` deja que un release use
 * el backend del PC por `http://<IP privada>` en la misma Wi-Fi (sin USB). Por defecto, false.
 */
export function permiteRedLocal(): boolean {
  return rawEnv.EXPO_PUBLIC_PERMITIR_RED_LOCAL?.trim() === 'true';
}

/**
 * Problema de configuración de la URL de inferencia, o null si es válida.
 * En builds de release (sin Metro ni `adb reverse`) debe ser HTTPS pública (Render o Cloud Run):
 * `localhost` solo funciona en desarrollo con el PC conectado. Con `permitirRedLocal` se acepta
 * además una IP privada de la LAN (http o https); el loopback sigue rechazado.
 */
export function problemaUrlInferencia(
  url: string,
  esRelease: boolean,
  permitirRedLocal = false,
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'La URL del servicio de clasificación no es válida.';
  }
  if (!esRelease) return null;
  const host = parsed.hostname;
  if (permitirRedLocal && HOST_RED_PRIVADA.test(host) && /^https?:$/.test(parsed.protocol)) {
    return null;
  }
  if (parsed.protocol !== 'https:' || HOST_LOOPBACK.test(host) || HOST_RED_PRIVADA.test(host)) {
    return (
      'Esta versión de la app no tiene configurado el servicio de clasificación en la nube ' +
      '(EXPO_PUBLIC_INFERENCE_API_URL debe ser una URL https pública).'
    );
  }
  return null;
}

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached === null) {
    cached = {
      supabaseUrl: required('EXPO_PUBLIC_SUPABASE_URL'),
      supabaseAnonKey: required('EXPO_PUBLIC_SUPABASE_ANON_KEY'),
      inferenceApiUrl: required('EXPO_PUBLIC_INFERENCE_API_URL'),
    };
  }
  return cached;
}
