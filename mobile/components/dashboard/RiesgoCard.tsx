/**
 * Tarjeta de riesgo climático de roya amarilla (Bloque 4, CLAUDE.md §5.12): nivel, ventanas
 * favorables y hora de consulta, con el aviso orientativo y la atribución a Open-Meteo.
 * El permiso de notificaciones se pide desde aquí, tras explicar para qué sirve.
 *
 * UX Etapa B: el nivel lleva ícono + texto, la carga reserva el espacio con un esqueleto (no
 * empuja el contenido) y los errores de red se explican en lenguaje claro.
 * Skill §5 (compacta): cabecera con el nivel, KPI de horas favorables en grande, ventanas
 * plegadas si hay más de una y «Actualizar» como botón de ícono. Skill §4: el aviso de riesgo va
 * como nota breve junto a la atribución a Open-Meteo (siempre visible), sin banner amarillo.
 */
import {
  BellRing,
  ChevronDown,
  ChevronUp,
  Clock3,
  RefreshCw,
  ShieldCheck,
  Siren,
  TriangleExclamationPoint,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { OpenMeteoAttribution } from '@/components/OpenMeteoAttribution';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { Skeleton, SkeletonGrupo } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { useAccionUnica } from '@/hooks/useAccionUnica';
import type { EstadoRiesgo } from '@/hooks/useRiesgoClimatico';
import { mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { formatearFechaHora } from '@/services/format';
import { UMBRALES_RIESGO } from '@/services/weatherRiskService';
import { AVISO_RIESGO_BREVE, ETIQUETA_NIVEL, type NivelRiesgo } from '@/types/riesgo';

const VARIANTE_NIVEL: Record<NivelRiesgo, BadgeVariant> = {
  bajo: 'success',
  moderado: 'warning',
  alto: 'destructive',
};

const ICONO_NIVEL: Record<NivelRiesgo, LucideIcon> = {
  bajo: ShieldCheck,
  moderado: TriangleExclamationPoint,
  alto: Siren,
};

const DESCRIPCION_NIVEL: Record<NivelRiesgo, string> = {
  bajo: 'Sin horas favorables para la roya amarilla en las próximas 72 h.',
  moderado: 'Hay horas favorables aisladas: mantén las inspecciones habituales.',
  alto: `Rachas de ${UMBRALES_RIESGO.horasRachaAlto} h o más con condiciones favorables: aumenta la frecuencia de inspección.`,
};

function CargandoRiesgo() {
  return (
    <SkeletonGrupo etiqueta="Consultando el pronóstico…" className="gap-2.5">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-3 w-1/2" />
    </SkeletonGrupo>
  );
}

export function RiesgoCard({ estado, online }: { estado: EstadoRiesgo; online: boolean }) {
  const { riesgo, sinCoordenadas, cargando, error, permisoAvisos, activarAvisos, refrescar } = estado;
  const avisos = useAccionUnica(activarAvisos);
  const [verVentanas, setVerVentanas] = useState(false);
  const ventanas = riesgo?.ventanas.slice(0, 3) ?? [];
  // Con más de una ventana la lista empieza plegada: el resumen del predio queda a la vista.
  const plegable = ventanas.length > 1;
  const mostrarVentanas = ventanas.length > 0 && (!plegable || verVentanas);
  return (
    <Card testID="riesgo-card" className="gap-3">
      <View className="flex-row items-center justify-between gap-2">
        <CardTitle className="flex-1">Riesgo de roya amarilla</CardTitle>
        {riesgo !== null && (
          <Badge variant={VARIANTE_NIVEL[riesgo.nivel]} icono={ICONO_NIVEL[riesgo.nivel]}>
            {ETIQUETA_NIVEL[riesgo.nivel]}
          </Badge>
        )}
      </View>

      {sinCoordenadas ? (
        <Text variant="cuerpo">Registra la ubicación del predio para calcular el riesgo.</Text>
      ) : riesgo === null ? (
        cargando ? (
          <CargandoRiesgo />
        ) : (
          <Text variant="cuerpo">
            {online
              ? error !== null
                ? mensajeAmigable(error, 'clima')
                : 'Aún sin evaluación. Actualiza el pronóstico.'
              : 'Sin señal de internet: se calculará al volver la conexión.'}
          </Text>
        )
      ) : (
        <>
          {/* KPI principal (skill §5): horas favorables en grande, cifras tabulares. */}
          <View
            accessible
            accessibilityLabel={`${riesgo.horasFavorables} horas favorables en las próximas 72 horas`}
            className="flex-row items-baseline gap-2"
          >
            <Text className="text-3xl font-bold tabular-nums text-titulo">{riesgo.horasFavorables}</Text>
            <Text variant="cuerpo" className="flex-1">
              h favorables en 72 h
            </Text>
          </View>
          <Text variant="cuerpo" className="text-titulo">
            {DESCRIPCION_NIVEL[riesgo.nivel]}
          </Text>
          <Text variant="meta">7–20 °C con HR ≥ 85 % o lluvia</Text>
          {plegable && (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: verVentanas }}
              onPress={() => setVerVentanas((v) => !v)}
              className="min-h-12 flex-row items-center gap-2 active:opacity-60"
            >
              <Clock3 size={18} color={paleta.primary} />
              <Text className="flex-1 text-sm font-semibold text-primary">
                {verVentanas ? 'Ocultar ventanas horarias' : `Ver ${ventanas.length} ventanas horarias`}
              </Text>
              {verVentanas ? <ChevronUp size={20} color={paleta.primary} /> : <ChevronDown size={20} color={paleta.primary} />}
            </Pressable>
          )}
          {mostrarVentanas && (
            <View className="gap-1.5 rounded-xl bg-background p-3">
              {ventanas.map((v) => (
                <View key={v.inicio} className="flex-row items-center gap-2">
                  <Clock3 size={14} color={v.alta ? paleta.destructive : paleta.meta} />
                  <Text variant="cuerpo" className="flex-1 tabular-nums">
                    {formatearFechaHora(v.inicio)} → {formatearFechaHora(v.fin)}
                  </Text>
                  <Text variant="meta" className="tabular-nums">
                    {v.horas} h{v.alta ? ' · alta' : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}

      {permisoAvisos === false && !sinCoordenadas && (
        <View className="gap-1.5">
          {/* El permiso se pide tras explicar para qué sirve (CLAUDE.md §5.12). */}
          <Text variant="meta">Aviso en este teléfono 2 h antes de una racha alta. Sin envío de datos.</Text>
          <Button
            variant="outline"
            icono={BellRing}
            loading={avisos.enCurso}
            loadingText="Activando…"
            onPress={() => void avisos.ejecutar()}
            testID="activar-avisos"
          >
            Activar avisos
          </Button>
        </View>
      )}

      <View className="flex-row items-center gap-2">
        <Text variant="meta" className="flex-1">
          {riesgo !== null
            ? `Consultado ${formatearFechaHora(riesgo.consultadoAt)}${!online ? ' · sin conexión' : ''}${
                error !== null ? ' · no se pudo actualizar' : ''
              }`
            : ''}
        </Text>
        {online && !sinCoordenadas && (
          <Button
            variant="ghost"
            size="icon"
            icono={RefreshCw}
            accessibilityLabel="Actualizar pronóstico"
            loading={cargando && riesgo !== null}
            disabled={cargando}
            onPress={refrescar}
          >
            {null}
          </Button>
        )}
      </View>

      {/* Atribución, humedad foliar y alerta orientativa en un solo pie compacto (CLAUDE.md §5.12). */}
      <OpenMeteoAttribution nota={AVISO_RIESGO_BREVE} />
    </Card>
  );
}
