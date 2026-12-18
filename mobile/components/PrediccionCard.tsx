import { View } from 'react-native';

import { AvisoOrientativo } from '@/components/AvisoOrientativo';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { distribucionOrdenada } from '@/db/repositories/predicciones';
import { cn } from '@/lib/utils';
import { formatearFechaHora } from '@/services/format';
import { agruparDistribucion, grupoDeClase } from '@/services/resumenPrediccion';
import {
  CLASES_MODELO,
  ETIQUETAS_GRUPO,
  MENSAJE_GRUPO,
  UMBRAL_CONFIANZA_BAJA,
  etiquetaClase,
} from '@/types/inferencia';
import type { PrediccionIaLocal } from '@/types/local';

const porcentaje = (p: number): string => `${Math.round(p * 100)} %`;

/**
 * `resumida` (agricultor): 3 grupos centrados en la roya amarilla (roya amarilla, sin signos y
 * otra afección foliar) más un mensaje informativo. `completa` (agrónomo): las 5 clases del
 * modelo, para el diagnóstico diferencial.
 */
export type VistaPrediccion = 'resumida' | 'completa';

function BarraProbabilidad({ etiqueta, probabilidad, elegida }: { etiqueta: string; probabilidad: number; elegida: boolean }) {
  return (
    <View className="gap-1" accessible accessibilityLabel={`${etiqueta}: ${porcentaje(probabilidad)}`}>
      {/* Nombre completo en su línea: truncado, «roya parda» y «roya amarilla» se confunden. */}
      <Text variant="cuerpo" className={cn(elegida && 'font-semibold text-titulo')}>
        {etiqueta}
      </Text>
      <View className="flex-row items-center gap-2">
        <View className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
          {/* Ancho dinámico (probabilidad): no expresable como clase. */}
          <View
            className={cn('h-2.5 rounded-full', elegida ? 'bg-primary' : 'bg-input')}
            style={{ width: `${Math.max(0, Math.min(1, probabilidad)) * 100}%` }}
          />
        </View>
        <Text variant="meta" className="min-w-12 text-right">
          {porcentaje(probabilidad)}
        </Text>
      </View>
    </View>
  );
}

/**
 * Resultado de la clasificación visual. El aviso orientativo va siempre primero.
 * UX Etapa C: la clase predicha destaca en su barra; la versión del modelo va como metadato.
 * `aviso={false}` solo cuando la sección que la contiene ya muestra UN aviso para todas las
 * tarjetas, antes de ellas (detalle de la observación, bloque «Preliminar · IA»).
 */
export function PrediccionCard({
  prediccion,
  aviso = true,
  vista = 'resumida',
}: {
  prediccion: PrediccionIaLocal;
  aviso?: boolean;
  vista?: VistaPrediccion;
}) {
  const baja = prediccion.confianza < UMBRAL_CONFIANZA_BAJA;
  const grupo = grupoDeClase(prediccion.clase_predicha);
  const grupos = agruparDistribucion(prediccion.distribucion_clases);
  const probabilidadGrupo = grupos.find((g) => g.grupo === grupo)?.probabilidad ?? prediccion.confianza;
  return (
    <Card className="gap-3" testID="prediccion-card">
      {aviso && <AvisoOrientativo />}
      <View className="gap-0.5">
        <Text variant="meta">Resultado preliminar</Text>
        {vista === 'completa' ? (
          <>
            <Text className="text-lg font-semibold text-titulo">{etiquetaClase(prediccion.clase_predicha)}</Text>
            <Text variant="cuerpo">Confianza del modelo: {porcentaje(prediccion.confianza)}</Text>
          </>
        ) : (
          <>
            <Text className="text-lg font-semibold text-titulo">{ETIQUETAS_GRUPO[grupo]}</Text>
            <Text variant="cuerpo" testID="mensaje-grupo">
              {MENSAJE_GRUPO[grupo]}
            </Text>
            <Text variant="meta">Probabilidad estimada: {porcentaje(probabilidadGrupo)}</Text>
          </>
        )}
      </View>
      {baja && (
        <View className="rounded-lg bg-warning-soft p-3">
          <Text variant="cuerpo" className="text-warning-strong">
            Resultado poco concluyente: la confianza es baja. Toma otra foto con buena luz y consulta a tu agrónomo.
          </Text>
        </View>
      )}
      <View className="gap-2.5">
        {vista === 'completa'
          ? distribucionOrdenada(prediccion.distribucion_clases, CLASES_MODELO).map((d) => (
              <BarraProbabilidad
                key={d.clase}
                etiqueta={etiquetaClase(d.clase)}
                probabilidad={d.probabilidad}
                elegida={d.clase === prediccion.clase_predicha}
              />
            ))
          : grupos.map((g) => (
              <BarraProbabilidad
                key={g.grupo}
                etiqueta={ETIQUETAS_GRUPO[g.grupo]}
                probabilidad={g.probabilidad}
                elegida={g.grupo === grupo}
              />
            ))}
      </View>
      <Text variant="meta">
        Versión del modelo {prediccion.checkpoint_version} · {formatearFechaHora(prediccion.created_at)}
      </Text>
    </Card>
  );
}
