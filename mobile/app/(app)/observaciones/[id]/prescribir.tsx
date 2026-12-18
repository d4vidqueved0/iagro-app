import { useLocalSearchParams, useRouter } from 'expo-router';
import { ShieldX } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { FormField } from '@/components/FormField';
import { OfflineBanner } from '@/components/OfflineBanner';
import { DatosPlaguicida } from '@/components/revision/DatosPlaguicida';
import { SelectorCatalogo } from '@/components/revision/SelectorCatalogo';
import { PantallaVacia } from '@/components/StatusScreens';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { listPrescribibles } from '@/db/repositories/catalogo';
import { getObservacion } from '@/db/repositories/observaciones';
import { prescribirLocal } from '@/db/repositories/revision';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useOperacionRevision } from '@/hooks/useOperacionRevision';
import { useRolPredio } from '@/hooks/useRolPredio';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable, mensajeVisible } from '@/lib/mensajes';
import { formatearFechaHora } from '@/services/format';

/**
 * Prescripción del agrónomo asignado sobre una observación ACEPTADA (funciona offline).
 * UX Etapa C: el teclado no tapa la dosis, «Prescribir» fijo al pie con el motivo si falta un
 * dato, «Guardando prescripción…» y confirmación breve al terminar.
 * QA 2026-12: dos pasos en la misma pantalla. 1) elegir el producto en una lista compacta con
 * búsqueda; 2) su ficha completa con la dosis y las indicaciones a la vista, sin bajar por el
 * catálogo. «Cambiar producto» vuelve al paso 1 sin perder lo escrito.
 */
export default function PrescribirScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const op = useOperacionRevision();
  const toast = useToast();
  const [producto, setProducto] = useState<string | null>(null);
  const [paso, setPaso] = useState<'producto' | 'dosis'>('producto');
  const [dosis, setDosis] = useState('');
  const [notas, setNotas] = useState('');

  const query = useCallback(async () => {
    const obs = await getObservacion(db, userId, id);
    return obs === null ? null : { obs, productos: await listPrescribibles(db) };
  }, [db, userId, id]);
  const { state, reload } = useLocalQuery(query);
  const rol = useRolPredio(state.status === 'ready' ? state.data?.obs.predio_id : null);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir la prescripción"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) return <EmptyState pantallaCompleta titulo="Observación no encontrada" descripcion="Puede que se haya eliminado." />;
  const { obs, productos } = state.data;
  if (rol !== null && rol !== 'agronomo') {
    return (
      <EmptyState
        pantallaCompleta
        icono={ShieldX}
        titulo="Sin autorización"
        descripcion="Solo un agrónomo asignado al predio puede prescribir."
      />
    );
  }
  if (obs.estado_revision !== 'aceptada') {
    return (
      <EmptyState
        pantallaCompleta
        icono={ShieldX}
        titulo="Observación sin dictamen de aceptación"
        descripcion="Solo se prescribe sobre observaciones aceptadas por un agrónomo. La IA no autoriza tratamientos."
      />
    );
  }

  const elegido = productos.find((p) => p.id === producto) ?? null;
  const enDosis = paso === 'dosis' && elegido !== null;
  const motivo = producto === null ? 'Elige un producto del catálogo.' : dosis.trim() === '' ? 'Indica la dosis prescrita.' : null;
  const guardar = async (): Promise<void> => {
    if (producto === null || op.guardando) return;
    const ok = await op.ejecutar((tx, uid) =>
      prescribirLocal(tx, uid, {
        observacion_id: obs.id,
        plaguicida_sag_id: producto,
        dosis_prescrita: dosis,
        notas: notas.trim() === '' ? null : notas,
      }),
    );
    if (ok) {
      toast.exito('Prescripción guardada. Se enviará al sincronizar.');
      router.back();
    }
  };

  return (
    <PantallaFormulario
      cabecera={<OfflineBanner />}
      pie={
        enDosis ? (
          <>
            {motivo !== null && (
              <Text variant="meta" className="text-center">
                {motivo}
              </Text>
            )}
            <Button
              size="lg"
              loading={op.guardando}
              loadingText="Guardando prescripción…"
              disabled={motivo !== null}
              onPress={() => void guardar()}
            >
              Prescribir
            </Button>
          </>
        ) : undefined
      }
    >
      <DisclaimerBanner variant="dictamen" compacto />
      <Text variant="meta" testID="paso-prescripcion">
        {enDosis ? 'Paso 2 de 2 · Dosis e indicaciones' : 'Paso 1 de 2 · Elige el producto'}
      </Text>
      <Text variant="cuerpo">
        Observación del {formatearFechaHora(obs.fecha_observacion)} · {obs.variedad_trigo_snap}
      </Text>
      {!enDosis ? (
        <View className="gap-2">
          <Label>Producto del catálogo SAG</Label>
          <SelectorCatalogo
            productos={productos}
            onSeleccionar={(pid) => {
              setProducto(pid);
              setPaso('dosis');
            }}
          />
        </View>
      ) : (
        <>
          <Card className="gap-3" testID="producto-elegido">
            <DatosPlaguicida producto={elegido} />
            <Button variant="outline" onPress={() => setPaso('producto')}>
              Cambiar producto
            </Button>
          </Card>
          <FormField
            label="Dosis prescrita"
            value={dosis}
            onChangeText={setDosis}
            maxLength={200}
            placeholder={`Etiqueta: ${elegido.dosis_etiqueta}`}
          />
          <FormField label="Indicaciones (opcional)" value={notas} onChangeText={setNotas} multiline maxLength={2000} />
          <Text variant="meta">
            Al sincronizar, el servidor vuelve a comprobar que el producto siga vigente y guarda una copia fija del
            registro, la dosis de etiqueta, la carencia y el reingreso.
          </Text>
          <MensajeError>{op.error !== null ? mensajeVisible(op.error, 'guardar') : null}</MensajeError>
        </>
      )}
    </PantallaFormulario>
  );
}
