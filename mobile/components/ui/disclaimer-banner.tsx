/**
 * Avisos obligatorios (CLAUDE.md §1 y §5.6) con los textos oficiales, sin duplicarlos:
 * - `ia`: la clasificación es orientativa, no un diagnóstico agronómico autónomo.
 * - `dictamen`: la IA no autoriza tratamientos; solo el agrónomo asignado.
 * - `clima`: atribución a Open-Meteo (CC BY 4.0) con enlace y aclaración de que no mide
 *   humedad foliar directa.
 * - `riesgo`: la alerta climática es orientativa y no autoriza tratamientos. En la tarjeta de
 *   riesgo se usa `clima` con `nota` (versión compacta); `riesgo` queda para Avisos legales.
 * - `alerta`: la alerta de roya amarilla cercana (de un agrónomo) es orientativa y no autoriza
 *   tratamientos.
 * No se pueden cerrar.
 */
import { CloudSun, TriangleExclamationPoint } from 'lucide-react-native';
import { Linking, Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';
import { AVISO_ALERTA_CERCANA } from '@/types/alertaRoya';
import { AVISO_HUMEDAD_FOLIAR, ATRIBUCION_OPEN_METEO as OM } from '@/types/atribucion';
import { AVISO_DICTAMEN } from '@/types/fase8';
import { AVISO_ORIENTATIVO, TITULO_AVISO_ORIENTATIVO } from '@/types/inferencia';
import { AVISO_RIESGO_CLIMATICO } from '@/types/riesgo';

export type DisclaimerVariant = 'ia' | 'dictamen' | 'clima' | 'riesgo' | 'alerta';

const TEXTO_AVISO: Record<Exclude<DisclaimerVariant, 'clima'>, string> = {
  ia: AVISO_ORIENTATIVO,
  dictamen: AVISO_DICTAMEN,
  riesgo: AVISO_RIESGO_CLIMATICO,
  alerta: AVISO_ALERTA_CERCANA,
};

export function DisclaimerBanner({
  variant,
  className,
  compacto = false,
  nota,
}: {
  variant: DisclaimerVariant;
  className?: string;
  /** Versión sobria para tarjetas (texto más chico, sin título): mismo texto oficial. */
  compacto?: boolean;
  /** Solo `clima`: línea extra bajo la atribución (p. ej. la alerta orientativa de riesgo). */
  nota?: string | undefined;
}) {
  if (variant === 'clima') {
    // Todo el bloque es el enlace: objetivo táctil de 48 px (antes era solo la palabra).
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${OM.prefijo} ${OM.enlace} ${OM.licencia}. ${AVISO_HUMEDAD_FOLIAR}${
          nota !== undefined ? ` ${nota}` : ''
        }`}
        accessibilityHint="Abre el sitio de Open-Meteo"
        onPress={() => void Linking.openURL(OM.url)}
        className={cn('min-h-12 flex-row gap-2 rounded-lg py-1 active:opacity-70', className)}
      >
        <CloudSun size={20} color={paleta.cuerpo} />
        {/* Texto legal en `text-sm` y color `cuerpo` (#334155): legible bajo luz solar (UI Etapa 1). */}
        <View className="flex-1 gap-1">
          <Text className="text-sm leading-5 text-cuerpo">
            {OM.prefijo} <Text className="font-semibold text-primary underline">{OM.enlace}</Text> {OM.licencia}
          </Text>
          <Text className="text-sm leading-5 text-cuerpo">{AVISO_HUMEDAD_FOLIAR}</Text>
          {nota !== undefined && <Text className="text-sm leading-5 text-cuerpo">{nota}</Text>}
        </View>
      </Pressable>
    );
  }

  const ia = variant === 'ia';
  const texto = TEXTO_AVISO[variant];
  return (
    <View
      accessible
      accessibilityLabel={`Aviso: ${texto}`}
      testID={ia ? 'aviso-orientativo' : `aviso-${variant}`}
      className={cn(
        'flex-row rounded-lg border-l-4 border-warning bg-warning-soft',
        compacto ? 'gap-2 px-3 py-2.5' : 'gap-3 p-3',
        className,
      )}
    >
      <TriangleExclamationPoint size={compacto ? 18 : 22} color={paleta.warningStrong} />
      <View className="flex-1 gap-1">
        {ia && !compacto && <Text className="text-sm font-semibold text-warning-strong">{TITULO_AVISO_ORIENTATIVO}</Text>}
        {/* Incluso compacto, el texto legal va en `text-sm` (UI Etapa 1, lectura al sol). */}
        <Text className="text-sm leading-5 text-warning-foreground">{texto}</Text>
      </View>
    </View>
  );
}
