import { useState } from 'react';

import { DialogoFormulario } from '@/components/cuenta/DialogoFormulario';
import { FormField } from '@/components/FormField';
import { PROPS_SIN_AUTOFILL } from '@/components/ui/input';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { MAX_MOTIVO_RECHAZO } from '@/services/admin';

interface Props {
  nombre: string;
  onCerrar: () => void;
  /** Recibe el motivo tal cual (puede venir vacío); la confirmación y el envío los hace el hook. */
  onContinuar: (motivo: string) => void;
}

/** Motivo opcional del rechazo de una solicitud de agrónomo (admin). Requiere conexión. */
export function RechazoSolicitudDialog({ nombre, onCerrar, onContinuar }: Props) {
  const { isOffline } = useNetworkStatus();
  const [motivo, setMotivo] = useState('');
  return (
    <DialogoFormulario
      abierto
      onCerrar={onCerrar}
      titulo="Rechazar solicitud"
      descripcion={`${nombre} verá el motivo en su cuenta y podrá postular de nuevo.`}
      error={null}
      enviando={false}
      sinConexion={isOffline}
      etiqueta="Continuar"
      etiquetaCarga="Continuando…"
      onEnviar={() => onContinuar(motivo)}
    >
      <FormField
        label="Motivo (opcional)"
        value={motivo}
        onChangeText={setMotivo}
        maxLength={MAX_MOTIVO_RECHAZO}
        multiline
        {...PROPS_SIN_AUTOFILL}
        placeholder="Ej.: no pudimos verificar el N° de registro"
      />
    </DialogoFormulario>
  );
}
