import { useState } from 'react';

import { DialogoFormulario } from '@/components/cuenta/DialogoFormulario';
import { FormField } from '@/components/FormField';
import { PROPS_SIN_AUTOFILL } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { actualizarPerfilLocal } from '@/db/repositories/perfil';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useToast } from '@/hooks/useToast';
import { mensajeVisible } from '@/lib/mensajes';
import {
  actualizarContacto,
  MAX_NOMBRE,
  NOTA_PRIVACIDAD_CONTACTO,
  validarNombre,
  validarTelefono,
} from '@/services/perfil';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  inicial: { nombre: string; telefono: string };
  /** Tras guardar en el servidor y en la réplica local. */
  onGuardado: () => void;
}

/** Edición en línea de nombre y teléfono (únicas columnas del perfil que escribe el usuario). */
export function EditarContactoDialog({ abierto, onCerrar, inicial, onGuardado }: Props) {
  const { db } = useDatabase();
  const userId = useUserId();
  const { isOffline } = useNetworkStatus();
  const toast = useToast();
  const [nombre, setNombre] = useState(inicial.nombre);
  const [telefono, setTelefono] = useState(inicial.telefono);
  const [errores, setErrores] = useState<{ nombre?: string | undefined; telefono?: string | undefined }>({});
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const guardar = async (): Promise<void> => {
    if (enviando) return;
    const n = validarNombre(nombre);
    const t = validarTelefono(telefono);
    setErrores({ nombre: n.ok ? undefined : n.mensaje, telefono: t.ok ? undefined : t.mensaje });
    if (!n.ok || !t.ok) return;
    setError(null);
    setEnviando(true);
    const r = await actualizarContacto(userId, { nombre_visible: n.valor, telefono: t.valor });
    if (!r.ok) {
      setEnviando(false);
      setError(mensajeVisible(r.mensaje, 'enviar'));
      return;
    }
    await actualizarPerfilLocal(db, userId, { nombre_visible: n.valor, telefono: t.valor }).catch(() => undefined);
    setEnviando(false);
    toast.exito('Datos de contacto actualizados');
    onGuardado();
  };

  return (
    <DialogoFormulario
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Datos de contacto"
      error={error}
      enviando={enviando}
      sinConexion={isOffline}
      etiqueta="Guardar"
      etiquetaCarga="Guardando…"
      onEnviar={() => void guardar()}
    >
      <FormField
        label="Nombre completo"
        value={nombre}
        onChangeText={setNombre}
        autoCapitalize="words"
        maxLength={MAX_NOMBRE}
        {...PROPS_SIN_AUTOFILL}
        placeholder="Ej.: Juan Pérez"
        error={errores.nombre}
      />
      <FormField
        label="Teléfono de contacto (opcional)"
        value={telefono}
        onChangeText={setTelefono}
        keyboardType="phone-pad"
        maxLength={20}
        {...PROPS_SIN_AUTOFILL}
        placeholder="+56 9 1234 5678"
        error={errores.telefono}
      />
      <Text variant="meta">{NOTA_PRIVACIDAD_CONTACTO}</Text>
    </DialogoFormulario>
  );
}
