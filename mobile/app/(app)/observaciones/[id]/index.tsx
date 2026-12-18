import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { LandPlot, MapPin, MessageSquareReply, SearchX } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { ClasificacionSection } from '@/components/ClasificacionSection';
import { ClimaCard } from '@/components/ClimaCard';
import { HeaderAccion } from '@/components/HeaderAccion';
import { CultivoObservacion } from '@/components/observacion/CultivoObservacion';
import { GaleriaObservacion } from '@/components/observacion/GaleriaObservacion';
import { OfflineBanner } from '@/components/OfflineBanner';
import { DictamenCard } from '@/components/revision/DictamenCard';
import { AlertaRoyaSeccion } from '@/components/revision/AlertaRoyaSeccion';
import { DictamenForm } from '@/components/revision/DictamenForm';
import { ControlDeTratamiento } from '@/components/seguimiento/ControlDeTratamiento';
import { PantallaVacia } from '@/components/StatusScreens';
import { TratamientosList } from '@/components/TratamientosList';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoDetalle } from '@/components/ui/encabezado-detalle';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { PantallaFormulario, useAltoTeclado } from '@/components/ui/pantalla-formulario';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { useDetalleObservacion } from '@/hooks/pantallas/useDetalleObservacion';
import { useMarcarDictamenVisto } from '@/hooks/useMarcarDictamenVisto';
import { mensajeAmigable } from '@/lib/mensajes';
import { formatearFechaHora } from '@/services/format';
import { formatearCoordenadas } from '@/services/location';

/**
 * Detalle de una observación. Orden por jerarquía de decisión: estado general (fecha, predio y
 * subparcela, red y estado profesional), el dictamen agronómico con los tratamientos vinculados,
 * el registro de campo (notas y clima) y, aparte y rotulado «Preliminar · IA», las fotos con la
 * clasificación orientativa bajo UN solo aviso. El formulario del agrónomo va después de la
 * evidencia, para dictaminar tras revisarla; la eliminación, al final.
 */
export default function ObservacionDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const d = useDetalleObservacion(id, () => router.back());
  const { state } = d;
  useMarcarDictamenVisto(state.status === 'ready' ? (state.data?.obs ?? null) : null, d.esDueno);
  // El comentario del dictamen está al final: con el teclado abierto se lleva a la vista
  // (edge-to-edge no achica la ventana; ver `PantallaFormulario`).
  const scrollRef = useRef<ScrollViewInstance>(null);
  const comentarioEnfocado = useRef(false);
  const altoTeclado = useAltoTeclado();
  useEffect(() => {
    if (altoTeclado === 0) {
      comentarioEnfocado.current = false;
      return;
    }
    if (comentarioEnfocado.current) scrollRef.current?.scrollToEnd({ animated: true });
  }, [altoTeclado]);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir la observación"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: d.reload }}
      />
    );
  }
  if (state.data === null) {
    return <EmptyState pantallaCompleta icono={SearchX} titulo="Observación no encontrada" descripcion="Puede que se haya eliminado." />;
  }

  const { obs, fotos, predicciones, tratamientos, pendiente, revisor, predioNombre, subparcelaNombre, subparcela } =
    state.data;
  const { estados, clasificar, isOnline } = d.clasificacion;
  const fotosSincronizadas = fotos.filter((f) => f.sync_status === 'synced').length;
  const lugar = [predioNombre, subparcelaNombre].filter((t): t is string => t !== null).join(' · ');

  return (
    <PantallaFormulario
      scrollRef={scrollRef}
      contentClassName="gap-4 p-4 pb-8"
      cabecera={
        <>
          <Stack.Screen
            options={{
              headerRight: d.esDueno
                ? () => (
                    <HeaderAccion
                      texto="Editar"
                      onPress={() => router.push({ pathname: '/observaciones/[id]/editar', params: { id: obs.id } })}
                    />
                  )
                : undefined,
            }}
          />
          <OfflineBanner />
        </>
      }
    >
      <EncabezadoDetalle
        enTarjeta
        antetitulo="Observación de campo"
        titulo={formatearFechaHora(obs.fecha_observacion)}
        meta={[
          lugar !== '' && { icono: LandPlot, texto: lugar },
          {
            icono: MapPin,
            texto:
              obs.lat !== null && obs.lng !== null
                ? formatearCoordenadas({ lat: obs.lat, lng: obs.lng, precision_m: obs.precision_gps_m })
                : 'Sin ubicación registrada',
          },
        ]}
        badges={
          <>
            <StatusBadge tipo="sync" estado={obs.sync_status} />
            <StatusBadge tipo="revision" estado={obs.estado_revision} />
          </>
        }
      />
      <ControlDeTratamiento obs={obs} />
      <CultivoObservacion variedad={obs.variedad_trigo_snap} subparcela={subparcela} />

      {/* Resolución profesional primero; la IA queda abajo, rotulada como preliminar. */}
      <DictamenCard revision={obs} revisor={revisor} pendienteDeEnvio={pendiente} />
      {d.esDueno && obs.estado_revision === 'requiere_antecedentes' && (
        // QA final: responder con notas o fotos; al enviar, vuelve a revisión del agrónomo.
        <Button
          icono={MessageSquareReply}
          onPress={() => router.push({ pathname: '/observaciones/[id]/editar', params: { id: obs.id } })}
        >
          Responder al agrónomo
        </Button>
      )}
      <TratamientosList
        tratamientos={tratamientos}
        onAgregar={
          d.esAgronomo && obs.estado_revision === 'aceptada'
            ? () => router.push({ pathname: '/observaciones/[id]/prescribir', params: { id: obs.id } })
            : undefined
        }
      />

      <View className="gap-2">
        <EncabezadoSeccion titulo="Notas de campo" />
        <Card testID="notas-de-campo">
          <Text variant="cuerpo" className={obs.notas !== null ? 'text-titulo' : undefined}>
            {obs.notas ?? 'Sin notas'}
          </Text>
        </Card>
      </View>
      <ClimaCard snapshotRaw={obs.clima_snapshot} tieneUbicacion={obs.lat !== null} />

      <View className="gap-3 border-t border-border pt-4" testID="seccion-preliminar-ia">
        <EncabezadoSeccion titulo="Preliminar · IA" />
        {/* Un solo aviso para toda la sección (fotos y resultados), antes de ellos. */}
        <DisclaimerBanner variant="ia" />
        <View className="gap-2">
          <EncabezadoSeccion titulo="Fotos" contador={fotos.length} />
          {fotos.length > 0 && (
            <Text variant="meta">
              {fotosSincronizadas === fotos.length
                ? 'Todas enviadas al servidor'
                : `${fotosSincronizadas} de ${fotos.length} enviadas al servidor`}
            </Text>
          )}
          <GaleriaObservacion fotos={fotos} online={isOnline} />
        </View>
        <ClasificacionSection
          aviso={false}
          vista={d.esAgronomo ? 'completa' : 'resumida'}
          fotos={fotos}
          predicciones={predicciones}
          estados={estados}
          isOnline={isOnline}
          onClasificar={(fotoId) => void clasificar(fotoId)}
        />
      </View>

      {d.esAgronomo && (
        <DictamenForm
          // Sin `key` ligada al estado: una sincronización no debe remontarlo y borrar el borrador.
          inicial={{
            estado: obs.estado_revision === 'pendiente_revision' ? null : obs.estado_revision,
            comentario: obs.comentario_agronomo,
          }}
          guardando={d.revision.guardando}
          error={d.revision.error}
          onGuardar={d.dictaminar}
          onPrescribir={() => router.push({ pathname: '/observaciones/[id]/prescribir', params: { id: obs.id } })}
          onFocusComentario={() => {
            comentarioEnfocado.current = true;
            if (altoTeclado > 0) scrollRef.current?.scrollToEnd({ animated: true });
          }}
        />
      )}

      {d.esAgronomo && obs.estado_revision === 'aceptada' && <AlertaRoyaSeccion observacionId={obs.id} />}

      {d.esDueno && (
        <View className="mt-4 gap-2 border-t border-border pt-5">
          <Button variant="destructive-outline" loading={d.eliminando} loadingText="Eliminando…" onPress={d.eliminar}>
            Eliminar observación
          </Button>
        </View>
      )}
    </PantallaFormulario>
  );
}
