/**
 * Alerta de roya amarilla a predios cercanos (agrónomo asignado, observación `aceptada`).
 * Funciona offline: la alerta se encola y el servidor la reparte al sincronizar. Quien la recibe
 * solo ve la distancia aproximada y la fecha, nunca el predio ni el dueño de origen.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { MensajeError } from '@/components/ui/mensaje-error';
import { Select } from '@/components/ui/select';
import { Text } from '@/components/ui/text';
import { mensajeVisible } from '@/lib/mensajes';
import { formatearFecha } from '@/services/format';
import {
  RADIO_ALERTA_DEFECTO,
  RADIOS_ALERTA_KM,
  VIGENCIA_ALERTA_DIAS,
  esRadioAlerta,
  type AlertaRoyaEmitidaLocal,
  type RadioAlertaKm,
} from '@/types/alertaRoya';

const OPCIONES = RADIOS_ALERTA_KM.map((r) => ({ value: String(r), label: `${r} km` }));

interface Props {
  alerta: AlertaRoyaEmitidaLocal | null;
  errorCola: string | null;
  guardando: boolean;
  error: string | null;
  onEmitir: (radio: RadioAlertaKm) => void;
  onAnular: () => void;
}

function estadoAlerta(a: AlertaRoyaEmitidaLocal): string {
  if (a.anulada_at !== null) return 'Anulación pendiente de envío.';
  if (a.sync_status !== 'synced' || a.predios_avisados === null) {
    return `Pendiente de envío · radio ${a.radio_km} km. Se enviará al sincronizar.`;
  }
  const predios = a.predios_avisados === 1 ? '1 predio' : `${a.predios_avisados} predios`;
  const vence = a.expira_at !== null ? ` · vigente hasta ${formatearFecha(a.expira_at)}` : '';
  return `Enviada a ${predios} en ${a.radio_km} km${vence}.`;
}

export function AlertaRoyaForm({ alerta, errorCola, guardando, error, onEmitir, onAnular }: Props) {
  const [radio, setRadio] = useState<RadioAlertaKm>(RADIO_ALERTA_DEFECTO);
  const confirmar = useConfirm();

  const emitir = (): void => {
    void confirmar({
      titulo: '¿Confirmas roya amarilla en esta observación?',
      descripcion:
        `Se avisará a los predios en un radio de ${radio} km para que revisen su trigo durante ` +
        `${VIGENCIA_ALERTA_DIAS} días. No verán tu predio, su dueño ni tu nombre.`,
      confirmar: 'Enviar alerta',
      variante: 'warning',
    }).then((ok) => {
      if (ok) onEmitir(radio);
    });
  };

  const anular = (): void => {
    void confirmar({
      titulo: '¿Anular la alerta?',
      descripcion: 'Los predios avisados dejarán de verla al sincronizar.',
      confirmar: 'Anular alerta',
      variante: 'destructive',
    }).then((ok) => {
      if (ok) onAnular();
    });
  };

  return (
    <Card testID="alerta-roya-form">
      <CardHeader>
        <CardTitle>Alerta a predios cercanos</CardTitle>
        <Text variant="meta">
          Si confirmas roya amarilla, avisa a los agricultores cercanos para que revisen su cultivo.
        </Text>
      </CardHeader>
      <CardContent className="gap-4">
        {alerta === null ? (
          <Select
            label="Radio del aviso"
            opciones={OPCIONES}
            value={String(radio)}
            onChange={(v) => {
              const n = Number(v);
              if (esRadioAlerta(n)) setRadio(n);
            }}
            testID="alerta-radio"
          />
        ) : (
          <View className="gap-1" testID="alerta-estado">
            <Text variant="etiqueta">Alerta activa</Text>
            <Text>{estadoAlerta(alerta)}</Text>
          </View>
        )}
        <MensajeError>
          {error !== null ? mensajeVisible(error, 'guardar') : errorCola !== null ? mensajeVisible(errorCola, 'guardar') : null}
        </MensajeError>
        <DisclaimerBanner variant="alerta" compacto />
        {alerta === null ? (
          <Button loading={guardando} loadingText="Guardando alerta…" onPress={emitir}>
            Avisar a predios cercanos
          </Button>
        ) : alerta.anulada_at === null ? (
          <Button variant="destructive-outline" loading={guardando} loadingText="Anulando…" onPress={anular}>
            Anular alerta
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
