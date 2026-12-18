/**
 * Mensajes humanos para errores (UX Etapa A). La UI nunca muestra un error técnico crudo: ni
 * mensajes en inglés de Supabase/PostgREST, ni `HTTP 403 [42501]`, ni nombres de tabla o UUID.
 * `mensajeAmigable` traduce cualquier error (objeto `Error` o texto ya formateado, como el
 * `ultimo_error` de la cola) a un mensaje claro, en español y orientado a la acción. El detalle
 * técnico se conserva aparte (`detalleTecnico`) para la pantalla de diagnóstico «Estado local».
 */
import { OperacionRechazadaError } from '@/db/repositories/revision';
import { SubparcelaInvalidaError } from '@/db/repositories/subparcelas';

export type ContextoMensaje =
  | 'guardar'
  | 'sincronizar'
  | 'clasificar'
  | 'eliminar'
  | 'leer'
  | 'enviar'
  | 'clima'
  | 'ubicacion'
  | 'sesion';

export type TipoError = 'sin_red' | 'servidor' | 'sesion' | 'permiso' | 'duplicado' | 'desconocido';

/** Errores de dominio cuyo mensaje ya está escrito para el usuario: se muestran tal cual. */
const ERRORES_DE_USUARIO = [SubparcelaInvalidaError, OperacionRechazadaError] as const;

const PATRONES: readonly (readonly [TipoError, RegExp])[] = [
  // Antes que «sin red»: el teléfono tiene internet, pero el servicio no responde.
  ['servidor', /sin conexi[oó]n con el (servicio|servidor)|servicio de clasificaci[oó]n/i],
  ['sin_red', /network request failed|failed to fetch|network ?error|sin conexi[oó]n|sin red|offline|ENOTFOUND|ECONNREFUSED/i],
  ['sesion', /HTTP 401|jwt|no hay sesi[oó]n|sesi[oó]n (expir|activa)|renovar la sesi[oó]n|not authenticated|refresh token/i],
  ['permiso', /HTTP 403|row[- ]level security|permission denied|42501|no pertenece al usuario|not authorized|forbidden/i],
  ['duplicado', /HTTP 409|duplicate key|23505|already exists/i],
  ['servidor', /HTTP 5\d\d|HTTP 408|HTTP 429|timeout|timed out|aborted|abort|tard[oó] demasiado|servidor (est[aá]|no)|activ[aá]ndose|despertando|respuesta (inesperada|del servidor)/i],
];

const SIN_RED: Record<ContextoMensaje, string> = {
  guardar:
    'Sin señal de internet: tu registro quedó guardado de forma segura en el teléfono y se enviará automáticamente al recuperar conexión.',
  sincronizar:
    'Sin señal de internet: tus registros siguen guardados de forma segura en el teléfono y se enviarán automáticamente al recuperar conexión.',
  clasificar:
    'Sin señal de internet: la foto quedó guardada en el teléfono. Podrás analizarla cuando vuelva la conexión.',
  eliminar: 'Sin señal de internet: el cambio quedó guardado en el teléfono y se aplicará al recuperar conexión.',
  leer: 'Sin señal de internet: mostramos lo que está guardado en el teléfono.',
  enviar: 'Esta acción necesita internet. Inténtalo de nuevo cuando tengas señal.',
  clima: 'Sin señal de internet: no pudimos consultar el pronóstico. Se actualizará al recuperar conexión.',
  ubicacion: 'No pudimos obtener tu ubicación. Revisa que el GPS esté encendido e inténtalo de nuevo.',
  sesion: 'Sin señal de internet: inicia sesión cuando tengas conexión.',
};

const POR_DEFECTO: Record<ContextoMensaje, string> = {
  guardar: 'No pudimos guardar el registro. Revisa los datos e inténtalo de nuevo.',
  sincronizar: 'Algunos registros no se pudieron enviar. Siguen guardados en el teléfono y se reintentarán solos.',
  clasificar: 'No pudimos analizar la foto. Inténtalo de nuevo en unos minutos.',
  eliminar: 'No pudimos eliminar el registro. Inténtalo de nuevo.',
  leer: 'No pudimos leer los datos guardados en el teléfono. Inténtalo de nuevo; si sigue pasando, reinicia la app.',
  enviar: 'No pudimos completar la acción. Inténtalo de nuevo en unos minutos.',
  clima: 'No pudimos consultar el pronóstico. Inténtalo de nuevo en unos minutos.',
  ubicacion: 'No pudimos obtener tu ubicación. Revisa que el GPS esté encendido e inténtalo de nuevo.',
  sesion: 'No pudimos iniciar sesión. Revisa tu correo y contraseña e inténtalo de nuevo.',
};

const COMUNES: Record<Exclude<TipoError, 'sin_red' | 'desconocido'>, string> = {
  servidor: 'No pudimos conectar con el servidor: puede estar despertando. Espera un momento e inténtalo de nuevo.',
  sesion: 'Tu sesión venció. Vuelve a iniciar sesión para continuar; tus registros siguen guardados en el teléfono.',
  permiso: 'No tienes permiso para esta acción en este predio. Si crees que es un error, contacta al dueño del predio.',
  duplicado: 'Este registro ya existe en el servidor. No hace falta volver a enviarlo.',
};

/** Texto técnico del error, sin traducir (solo para diagnóstico). */
export function detalleTecnico(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return String(error);
}

export function tipoDeError(error: unknown): TipoError {
  const texto = detalleTecnico(error);
  for (const [tipo, patron] of PATRONES) {
    if (patron.test(texto)) return tipo;
  }
  return 'desconocido';
}

export function mensajeAmigable(error: unknown, contexto: ContextoMensaje): string {
  if (ERRORES_DE_USUARIO.some((Clase) => error instanceof Clase)) return detalleTecnico(error);
  const tipo = tipoDeError(error);
  if (tipo === 'sin_red') return SIN_RED[contexto];
  if (tipo === 'desconocido') return POR_DEFECTO[contexto];
  return COMUNES[tipo];
}

/**
 * Para errores que llegan como texto ya formado (p. ej. de un hook): si es un mensaje de dominio
 * escrito para el usuario (sin rastro técnico), se muestra tal cual; si no, se traduce.
 */
export function mensajeVisible(texto: string, contexto: ContextoMensaje): string {
  return tipoDeError(texto) === 'desconocido' && !/HTTP|\[|Error:|TypeError|undefined|null/.test(texto)
    ? texto
    : mensajeAmigable(texto, contexto);
}
