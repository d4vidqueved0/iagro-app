import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';

/**
 * Aviso OBLIGATORIO (CLAUDE.md §1) en toda pantalla con resultados de IA. No se puede
 * ocultar ni cerrar; siempre se muestra antes del resultado. Delega en `DisclaimerBanner`.
 */
export function AvisoOrientativo() {
  return <DisclaimerBanner variant="ia" />;
}
