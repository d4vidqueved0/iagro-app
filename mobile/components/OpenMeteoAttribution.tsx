import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';

/**
 * Atribución obligatoria de la licencia de Open-Meteo (CC BY 4.0) — CLAUDE.md §5.6.
 * Los textos viven en `types/atribucion.ts`; la vista, en `DisclaimerBanner`.
 */
export function OpenMeteoAttribution({ nota }: { nota?: string }) {
  return <DisclaimerBanner variant="clima" nota={nota} />;
}
