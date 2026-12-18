/**
 * Cantidad + sustantivo con la concordancia correcta («1 subparcela», «2 subparcelas»), en vez
 * de «subparcela(s)» (UX Etapa B). Sin `plural` agrega «s» al singular.
 */
export function plural(n: number, singular: string, plural?: string): string {
  return `${n} ${n === 1 ? singular : (plural ?? `${singular}s`)}`;
}
