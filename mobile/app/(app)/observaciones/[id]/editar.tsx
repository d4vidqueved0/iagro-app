import { useLocalSearchParams } from 'expo-router';
import { FileQuestionMark } from 'lucide-react-native';
import { useCallback } from 'react';
import { View } from 'react-native';

import { FormField } from '@/components/FormField';
import { FotosField } from '@/components/FotosField';
import { GaleriaObservacion } from '@/components/observacion/GaleriaObservacion';
import { PhotoThumbnails } from '@/components/PhotoThumbnails';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SelectorEvolucion } from '@/components/SeguimientoCampos';
import { PantallaVacia } from '@/components/StatusScreens';
import { SubparcelaSelector } from '@/components/SubparcelaSelector';
import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { getObservacion, listFotografiasDeObservacion } from '@/db/repositories/observaciones';
import { listSubparcelasDePredio } from '@/db/repositories/subparcelas';
import { useEditarObservacion } from '@/hooks/pantallas/useEditarObservacion';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { mensajeAmigable } from '@/lib/mensajes';
import { MAX_NOTAS } from '@/services/validation';
import type { FotografiaLocal, ObservacionLocal, SubparcelaLocal } from '@/types/local';

export default function EditarObservacionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();

  const query = useCallback(async () => {
    const obs = await getObservacion(db, userId, id);
    if (obs === null) return null;
    const [subparcelas, fotos] = await Promise.all([
      listSubparcelasDePredio(db, userId, obs.predio_id),
      listFotografiasDeObservacion(db, obs.id),
    ]);
    return { obs, subparcelas, fotos };
  }, [db, userId, id]);
  const { state, reload } = useLocalQuery(query);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir la observación"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Observación no encontrada" descripcion="Puede que se haya eliminado." />;
  return <Formulario {...state.data} />;
}

interface FormularioProps {
  obs: ObservacionLocal;
  subparcelas: SubparcelaLocal[];
  fotos: FotografiaLocal[];
}

/**
 * Edición de una observación. UX Etapa C: el teclado no tapa las notas, «Guardar» fijo al pie
 * con «Guardando…», confirmación si se sale con cambios sin guardar y aviso breve al terminar.
 * QA final: fotos editables hasta el dictamen y respuesta a «requiere antecedentes».
 */
function Formulario({ obs, subparcelas, fotos }: FormularioProps) {
  const { isOnline } = useNetworkStatus();
  const e = useEditarObservacion(obs, fotos);
  const locales = e.conservadas.flatMap((f) => (f.local_path !== null ? [{ id: f.id, localPath: f.local_path }] : []));
  const remotas = e.conservadas.filter((f) => f.local_path === null);

  return (
    <PantallaFormulario
      cabecera={<OfflineBanner />}
      pie={
        <Button loading={e.guardando} loadingText="Guardando…" onPress={() => void e.guardar()}>
          {e.respondeAntecedentes ? 'Enviar antecedentes' : 'Guardar cambios'}
        </Button>
      }
    >
      {e.respondeAntecedentes && (
        <AvisoEnLinea icono={FileQuestionMark} titulo="Tu agrónomo pide más antecedentes">
          {obs.comentario_agronomo?.trim() ||
            'Agrega fotos o detalles en las notas. Al enviarlos, la observación vuelve a revisión.'}
        </AvisoEnLinea>
      )}
      <Text variant="meta">
        {e.editables
          ? 'La ubicación y la fecha son evidencia de campo y no se modifican. Las fotos se pueden cambiar hasta el dictamen.'
          : 'La ubicación, la fecha y las fotos son evidencia de campo: tras el dictamen no se modifican.'}
      </Text>
      {e.esControl && <SelectorEvolucion evolucion={e.campos.evolucion} onChange={e.campos.setEvolucion} />}
      {subparcelas.length > 0 && (
        <SubparcelaSelector subparcelas={subparcelas} value={e.campos.subparcelaId} onChange={e.campos.setSubparcelaId} />
      )}
      <FormField
        label="Notas de campo"
        value={e.campos.notas}
        onChangeText={e.campos.setNotas}
        multiline
        maxLength={MAX_NOTAS}
        error={e.errores.notas}
      />
      {e.editables ? (
        <View className="gap-2">
          {e.conservadas.length > 0 && <Label>Fotos guardadas</Label>}
          <PhotoThumbnails fotos={locales} onQuitar={e.quitarExistente} />
          {remotas.map((f, i) => (
            <View key={f.id} className="flex-row items-center justify-between gap-2">
              <Text variant="meta">{`Foto ${locales.length + i + 1} (en el servidor)`}</Text>
              <Button variant="destructive-outline" onPress={() => e.quitarExistente(f.id)}>
                Quitar
              </Button>
            </View>
          ))}
          <FotosField captura={e.captura} error={e.errores.fotos} ocupadas={e.conservadas.length} />
        </View>
      ) : (
        <GaleriaObservacion fotos={fotos} online={isOnline} />
      )}
      <MensajeError>{e.errorGeneral}</MensajeError>
    </PantallaFormulario>
  );
}
