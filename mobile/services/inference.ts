/**
 * Cliente de `POST /v1/predict` (FastAPI en Render). Solo envía el `fotografia_id`: el
 * backend descarga el binario ya sincronizado y valida la propiedad del predio.
 * Dependencias inyectables para probarlo sin red ni Supabase.
 */
import {
  CLASES_MODELO,
  PREFIJO_FOTO_NO_APTA,
  type PredictResponse,
  type ProbabilidadClase,
  type ResultadoClasificacion,
} from '@/types/inferencia';

/**
 * Render (plan gratuito) duerme el servicio tras 15 min sin tráfico y despertarlo, con PyTorch y
 * la descarga del checkpoint, tarda ~1 min. 90 s cubren ese arranque más la inferencia en CPU.
 */
export const TIMEOUT_INFERENCIA_MS = 90_000;

/** Mensaje cuando el servidor no responde a tiempo o responde 502/503 mientras arranca. */
export const MENSAJE_SERVIDOR_ACTIVANDOSE =
  'El servidor de clasificación se está activando tras un periodo sin uso (puede tardar hasta un minuto). Inténtalo de nuevo en unos segundos.';

export interface InferenceDeps {
  baseUrl: string;
  /** Access token vigente; con `forzarRefresco` renueva la sesión antes de devolverlo. */
  obtenerToken: (forzarRefresco: boolean) => Promise<string | null>;
  fetch: typeof fetch;
  timeoutMs?: number;
  /** Configuración inválida (p. ej. release apuntando a localhost): no se intenta la red. */
  problemaConfig?: string | null;
}

const MENSAJES: Readonly<Record<number, string>> = {
  403: 'No tienes autorización sobre el predio de esta fotografía.',
  404: 'La fotografía aún no está disponible en el servidor. Sincroniza e inténtalo de nuevo.',
  413: 'La imagen es demasiado grande para clasificarla.',
  422: 'La imagen no se pudo procesar (dañada o alterada).',
  502: MENSAJE_SERVIDOR_ACTIVANDOSE,
  503: MENSAJE_SERVIDOR_ACTIVANDOSE,
};

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function esProbabilidad(v: unknown): v is ProbabilidadClase {
  return (
    esObjeto(v) &&
    typeof v.clase === 'string' &&
    typeof v.probabilidad === 'number' &&
    v.probabilidad >= 0 &&
    v.probabilidad <= 1
  );
}

/** Valida la respuesta del servidor (sin `any`): 5 clases en el orden fijo del modelo. */
export function parsearRespuesta(v: unknown): PredictResponse | null {
  if (!esObjeto(v)) return null;
  const textos = ['prediccion_id', 'fotografia_id', 'clase_predicha', 'checkpoint_version', 'aviso', 'created_at'];
  if (!textos.every((k) => typeof v[k] === 'string' && v[k] !== '')) return null;
  if (typeof v.confianza !== 'number' || v.confianza < 0 || v.confianza > 1) return null;
  if (typeof v.desde_cache !== 'boolean' || v.modelo_arquitectura !== 'EfficientNetB0') return null;
  const dist = v.distribucion;
  if (!Array.isArray(dist) || dist.length !== CLASES_MODELO.length || !dist.every(esProbabilidad)) {
    return null;
  }
  const distribucion = dist.map((d) => ({ clase: d.clase, probabilidad: d.probabilidad }));
  if (distribucion.some((d, i) => d.clase !== CLASES_MODELO[i])) return null;
  if (!distribucion.some((d) => d.clase === v.clase_predicha)) return null;
  return {
    prediccion_id: v.prediccion_id as string,
    fotografia_id: v.fotografia_id as string,
    clase_predicha: v.clase_predicha as string,
    confianza: v.confianza,
    distribucion,
    modelo_arquitectura: 'EfficientNetB0',
    checkpoint_version: v.checkpoint_version as string,
    aviso: v.aviso as string,
    desde_cache: v.desde_cache,
    created_at: v.created_at as string,
  };
}

async function detalle(r: Response): Promise<string | null> {
  try {
    const body: unknown = await r.json();
    return esObjeto(body) && typeof body.detail === 'string' ? body.detail : null;
  } catch {
    return null;
  }
}

export function crearClienteInferencia(deps: InferenceDeps) {
  const url = `${deps.baseUrl.replace(/\/+$/, '')}/v1/predict`;
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_INFERENCIA_MS;

  async function enviar(fotografiaId: string, token: string): Promise<Response> {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), timeoutMs);
    try {
      return await deps.fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fotografia_id: fotografiaId }),
        signal: control.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return async function clasificar(fotografiaId: string): Promise<ResultadoClasificacion> {
    if (deps.problemaConfig != null) {
      return { ok: false, tipo: 'definitivo', status: null, mensaje: deps.problemaConfig };
    }
    let r: Response;
    try {
      let token = await deps.obtenerToken(false);
      if (token === null) return { ok: false, tipo: 'sin_sesion', status: null, mensaje: 'Inicia sesión de nuevo.' };
      r = await enviar(fotografiaId, token);
      if (r.status === 401) {
        // Token vencido o revocado: se renueva una sola vez.
        token = await deps.obtenerToken(true);
        if (token === null) return { ok: false, tipo: 'sin_sesion', status: 401, mensaje: 'Inicia sesión de nuevo.' };
        r = await enviar(fotografiaId, token);
      }
    } catch (error) {
      const abortado = error instanceof Error && error.name === 'AbortError';
      return {
        ok: false,
        tipo: 'reintentable',
        status: null,
        mensaje: abortado
          ? MENSAJE_SERVIDOR_ACTIVANDOSE
          : 'Sin conexión con el servicio de clasificación.',
      };
    }

    if (r.status === 200) {
      let body: unknown;
      try {
        body = await r.json();
      } catch {
        body = null;
      }
      const respuesta = parsearRespuesta(body);
      return respuesta === null
        ? { ok: false, tipo: 'definitivo', status: 200, mensaje: 'Respuesta del servidor no válida.' }
        : { ok: true, respuesta };
    }
    if (r.status === 401) {
      return { ok: false, tipo: 'sin_sesion', status: 401, mensaje: 'Inicia sesión de nuevo.' };
    }
    const servidor = await detalle(r);
    if (r.status === 422 && servidor?.startsWith(PREFIJO_FOTO_NO_APTA) === true) {
      // Foto oscura, quemada, plana, sin hoja o resultado no concluyente: el motivo ya viene en
      // español; la app lo muestra como aviso para tomar otra foto, no como error técnico.
      const motivo = servidor.slice(PREFIJO_FOTO_NO_APTA.length).trim();
      const texto = motivo.length > 0 ? motivo.charAt(0).toUpperCase() + motivo.slice(1) : servidor;
      return { ok: false, tipo: 'definitivo', status: 422, mensaje: texto, fotoNoApta: true };
    }
    const mensaje = MENSAJES[r.status] ?? servidor ?? `Error del servidor (HTTP ${r.status}).`;
    const tipo = r.status >= 500 || r.status === 429 ? 'reintentable' : 'definitivo';
    return { ok: false, tipo, status: r.status, mensaje };
  };
}

export type Clasificador = ReturnType<typeof crearClienteInferencia>;
