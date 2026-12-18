/**
 * Despierta el backend de inferencia antes de necesitarlo.
 *
 * Render (plan gratuito) duerme el servicio tras 15 min sin tráfico y despertarlo tarda ~1 min.
 * Un `GET /health` sin credenciales al empezar una sincronización o al abrir una observación le da
 * ventaja: cuando el usuario pide la clasificación, el servidor ya está arrancando o listo.
 * No espera la respuesta ni informa errores (es solo un aviso), y como máximo se envía una vez
 * cada `INTERVALO_DESPERTAR_MS`. No envía datos del usuario: solo la URL pública de salud.
 */

/** Render duerme a los 15 min: con 10 min, un servicio en uso nunca llega a dormirse por esto. */
export const INTERVALO_DESPERTAR_MS = 10 * 60_000;
/** Lo que puede tardar en despertar: más allá de esto se aborta la petición de aviso. */
export const TIMEOUT_DESPERTAR_MS = 90_000;

export interface DespertadorDeps {
  baseUrl: string;
  fetch: (url: string, init: { method: 'GET'; signal: AbortSignal }) => Promise<unknown>;
  now?: () => number;
  /** Configuración inválida (p. ej. release apuntando a localhost): no se intenta la red. */
  problemaConfig?: string | null;
}

/** Devuelve `despertar()`: dispara el aviso si corresponde y dice si lo envió. */
export function crearDespertador(deps: DespertadorDeps): () => boolean {
  const url = `${deps.baseUrl.replace(/\/+$/, '')}/health`;
  const now = deps.now ?? (() => Date.now());
  let ultimo: number | null = null;

  return function despertar(): boolean {
    if (deps.problemaConfig != null || deps.baseUrl.trim() === '') return false;
    const t = now();
    if (ultimo !== null && t - ultimo < INTERVALO_DESPERTAR_MS) return false;
    ultimo = t;
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), TIMEOUT_DESPERTAR_MS);
    deps
      .fetch(url, { method: 'GET', signal: control.signal })
      .catch(() => undefined)
      .finally(() => clearTimeout(timer));
    return true;
  };
}
