import { useState } from 'react';

import { DialogoFormulario } from '@/components/cuenta/DialogoFormulario';
import { FormField } from '@/components/FormField';
import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { PROPS_SIN_AUTOFILL } from '@/components/ui/input';
import { actualizarPerfilLocal } from '@/db/repositories/perfil';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useToast } from '@/hooks/useToast';
import { mensajeVisible } from '@/lib/mensajes';
import { MAX_REGISTRO, solicitarRolAgronomo, validarSolicitudAgronomo } from '@/services/perfil';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  telefonoInicial: string;
  onEnviada: () => void;
}

/**
 * Solicitud del perfil de agrónomo (CLAUDE.md §5.8): la RPC deja la solicitud en revisión; el rol
 * lo otorga solo un administrador. Al volver a postular se limpia el motivo del rechazo anterior.
 * Requiere conexión.
 */
export function SolicitudAgronomoDialog({ abierto, onCerrar, telefonoInicial, onEnviada }: Props) {
  const { db } = useDatabase();
  const userId = useUserId();
  const { isOffline } = useNetworkStatus();
  const toast = useToast();
  const [registro, setRegistro] = useState('');
  const [telefono, setTelefono] = useState(telefonoInicial);
  const [errores, setErrores] = useState<{ registro?: string | undefined; telefono?: string | undefined }>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (): Promise<void> => {
    if (enviando) return;
    const v = validarSolicitudAgronomo({ registro, telefono });
    if (!v.ok) {
      setErrores(v.errores);
      return;
    }
    setErrores({});
    setError(null);
    setEnviando(true);
    const r = await solicitarRolAgronomo(v.valor);
    if (!r.ok) {
      setEnviando(false);
      setError(mensajeVisible(r.mensaje, 'enviar'));
      return;
    }
    await actualizarPerfilLocal(db, userId, {
      estado_solicitud_agronomo: 'pendiente',
      registro_profesional: v.valor.registro,
      telefono: v.valor.telefono,
      motivo_rechazo_agronomo: null,
    }).catch(() => undefined);
    setEnviando(false);
    toast.exito('Solicitud enviada. Un administrador revisará tus antecedentes.');
    onEnviada();
  };

  return (
    <DialogoFormulario
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Solicitar perfil de Agrónomo"
      descripcion="Un administrador validará tus antecedentes antes de habilitar el dictamen y la prescripción."
      error={error}
      enviando={enviando}
      sinConexion={isOffline}
      etiqueta="Enviar solicitud"
      etiquetaCarga="Enviando solicitud…"
      onEnviar={() => void enviar()}
    >
      <AvisoEnLinea titulo="Tus predios propios dejarán de verse">
        Al aprobarse, tu cuenta pasa a agrónomo: solo trabajarás en los predios a los que te inviten. Los predios que
        registraste como agricultor quedan guardados, pero ocultos.
      </AvisoEnLinea>
      <FormField
        label="N° de registro profesional o institución"
        value={registro}
        onChangeText={setRegistro}
        maxLength={MAX_REGISTRO}
        {...PROPS_SIN_AUTOFILL}
        placeholder="Ej.: N° 1234 / INIA Carillanca"
        error={errores.registro}
      />
      <FormField
        label="Teléfono de contacto"
        value={telefono}
        onChangeText={setTelefono}
        keyboardType="phone-pad"
        maxLength={20}
        {...PROPS_SIN_AUTOFILL}
        placeholder="+56 9 1234 5678"
        error={errores.telefono}
      />
    </DialogoFormulario>
  );
}
