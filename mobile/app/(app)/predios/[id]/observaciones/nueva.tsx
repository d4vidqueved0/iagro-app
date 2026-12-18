import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { FormField } from '@/components/FormField';
import { FotosField } from '@/components/FotosField';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SeguimientoCampos } from '@/components/SeguimientoCampos';
import { TarjetaCultivo } from '@/components/observacion/TarjetaCultivo';
import { SubparcelaSelector } from '@/components/SubparcelaSelector';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { SkeletonFormulario } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { UbicacionField } from '@/components/UbicacionField';
import { VariedadTrigoField } from '@/components/VariedadTrigoField';
import { useNuevaObservacion } from '@/hooks/pantallas/useNuevaObservacion';
import { mensajeAmigable } from '@/lib/mensajes';
import { MAX_NOTAS } from '@/services/validation';

/**
 * Captura de una observación de campo. Con `?tratamiento=<id>` (Bloque 3) es un control
 * posterior de ese tratamiento: exige la evolución observada y al menos una foto.
 *
 * Bloques «Dónde» y «Evidencia» con `EncabezadoSeccion`, esqueleto con forma de formulario
 * mientras carga y «Guardar» fijo al pie. La lógica (sugerencia de subparcela por GPS, guarda
 * contra el doble toque y cámara con pausa de mapas) vive en `useNuevaObservacion`.
 */
export default function NuevaObservacionScreen() {
  const { id: predioId, tratamiento: tratamientoId } = useLocalSearchParams<{ id: string; tratamiento?: string }>();
  const router = useRouter();
  const f = useNuevaObservacion(predioId, tratamientoId);
  const { state, campos, errores } = f;

  if (state.status === 'loading') return <SkeletonFormulario />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos preparar la observación"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: f.reload }}
      />
    );
  }
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Predio no encontrado" descripcion="Puede que se haya eliminado." />;
  if (f.controlNoAdmitido) {
    return (
      <EmptyState
        pantallaCompleta
        titulo="No se puede registrar el control"
        descripcion="Solo se registran controles de tratamientos prescritos o aplicados de este predio."
        accion={{ etiqueta: 'Volver', onPress: () => router.back(), variante: 'outline' }}
      />
    );
  }
  const { subparcelas, tratamiento } = state.data;

  return (
    <PantallaFormulario
      cabecera={
        <>
          {f.esControl && <Stack.Screen options={{ title: 'Registrar control' }} />}
          <OfflineBanner />
        </>
      }
      pie={
        <Button
          size="lg"
          loading={f.guardando}
          loadingText="Guardando…"
          disabled={f.captura.procesando}
          onPress={() => void f.guardar()}
        >
          {f.esControl ? 'Guardar control' : 'Guardar observación'}
        </Button>
      }
    >
      {tratamiento !== null && (
        <SeguimientoCampos tratamiento={tratamiento} evolucion={campos.evolucion} onChange={f.setEvolucion} error={errores.evolucion} />
      )}

      <EncabezadoSeccion titulo="Dónde" />
      <UbicacionField label="Ubicación de la observación" value={campos.ubicacion} onChange={f.cambiarUbicacion} autoCapturar />
      <MensajeError variante="campo">{errores.ubicacion}</MensajeError>
      <TarjetaCultivo
        subparcela={f.subparcela}
        variedad={campos.variedad}
        {...(f.heredado !== null ? { nota: 'Heredado del diagnóstico inicial del tratamiento' } : {})}
      />
      {f.heredado === null && subparcelas.length > 0 && (
        <SubparcelaSelector
          subparcelas={subparcelas}
          value={campos.subparcelaId}
          sugeridaId={campos.sugeridaId}
          onChange={f.elegirSubparcela}
        />
      )}
      {f.pideVariedad && (
        <VariedadTrigoField
          label="Variedad de trigo"
          value={campos.variedadManual}
          onChange={f.setVariedadManual}
          error={errores.variedad}
          testID="select-variedad-observacion"
        />
      )}

      <EncabezadoSeccion titulo="Evidencia" className="border-t border-border pt-4" />
      <FotosField captura={f.captura} error={errores.fotos} />
      <FormField
        label="Notas de campo"
        value={campos.notas}
        onChangeText={f.setNotas}
        multiline
        maxLength={MAX_NOTAS}
        placeholder="Síntomas, estado fenológico, incidencia estimada…"
        error={errores.notas}
      />
      <MensajeError>{f.errorGeneral}</MensajeError>
      <Text variant="meta">El clima de la hora de la observación se consulta a Open-Meteo al sincronizar.</Text>
    </PantallaFormulario>
  );
}
