/**
 * «Anular prescripción» (agrónomo asignado, `prescrito`): diálogo de confirmación con el mismo
 * aspecto que `ConfirmDialog` (sin animación de entrada, botones ≥ 48 px) más el motivo
 * obligatorio. La anulación se guarda offline y viaja en la cola (`anulaciones`).
 */
import { Ban } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MensajeError } from '@/components/ui/mensaje-error';
import { anularPrescripcionLocal } from '@/db/repositories/anulacion';
import { useOperacionRevision } from '@/hooks/useOperacionRevision';
import { useToast } from '@/hooks/useToast';
import { mensajeVisible } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { MAX_MOTIVO_ANULACION } from '@/types/fase8';

interface Props {
  tratamientoId: string;
  producto: string;
  onAnulado: () => void;
}

export function AnularPrescripcion({ tratamientoId, producto, onAnulado }: Props) {
  const op = useOperacionRevision();
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  const cerrar = (): void => {
    setAbierto(false);
    setError(undefined);
  };

  const anular = async (): Promise<void> => {
    if (op.guardando) return;
    if (motivo.trim() === '') {
      setError('Indica el motivo de la anulación.');
      return;
    }
    const ok = await op.ejecutar((tx, uid) => anularPrescripcionLocal(tx, uid, tratamientoId, motivo));
    if (ok) {
      cerrar();
      toast.exito('Prescripción anulada. Se enviará al sincronizar.');
      onAnulado();
    }
  };

  return (
    <>
      <Button variant="destructive-outline" icono={Ban} onPress={() => setAbierto(true)} testID="anular-prescripcion">
        Anular prescripción
      </Button>
      {abierto && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) cerrar();
          }}
        >
          <DialogContent ocultarCerrar testID="anular-dialog">
            <View className="h-14 w-14 items-center justify-center self-center rounded-full bg-destructive-soft">
              <Ban size={28} color={paleta.destructive} strokeWidth={2} />
            </View>
            <DialogHeader className="items-center pr-0">
              <DialogTitle className="text-center">¿Anular la prescripción?</DialogTitle>
              <DialogDescription className="text-center text-base leading-6">
                {`${producto}. El agricultor verá la anulación y su motivo; no se puede deshacer.`}
              </DialogDescription>
            </DialogHeader>
            <FormField
              label="Motivo de la anulación"
              value={motivo}
              onChangeText={(t) => {
                setMotivo(t);
                setError(undefined);
              }}
              multiline
              maxLength={MAX_MOTIVO_ANULACION}
              error={error}
              testID="motivo-anulacion"
            />
            <MensajeError>{op.error !== null ? mensajeVisible(op.error, 'guardar') : null}</MensajeError>
            <DialogFooter className="flex-col justify-start gap-2">
              <Button
                variant="destructive"
                className="w-full"
                loading={op.guardando}
                loadingText="Anulando…"
                onPress={() => void anular()}
              >
                Anular prescripción
              </Button>
              <Button variant="outline" className="w-full" onPress={cerrar}>
                Cancelar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
