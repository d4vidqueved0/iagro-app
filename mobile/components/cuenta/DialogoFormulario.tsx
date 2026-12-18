import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MensajeError } from '@/components/ui/mensaje-error';
import { Text } from '@/components/ui/text';

interface DialogoFormularioProps {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  error: string | null;
  enviando: boolean;
  /** Sin conexión: la acción se deshabilita (las escrituras del perfil son en línea). */
  sinConexion: boolean;
  etiqueta: string;
  etiquetaCarga: string;
  onEnviar: () => void;
}

/** Diálogo con campos y una acción en línea (Cuenta: editar contacto, solicitar agrónomo). */
export function DialogoFormulario({
  abierto,
  onCerrar,
  titulo,
  descripcion,
  children,
  error,
  enviando,
  sinConexion,
  etiqueta,
  etiquetaCarga,
  onEnviar,
}: DialogoFormularioProps) {
  return (
    <Dialog
      open={abierto}
      onOpenChange={(v) => {
        if (!v && !enviando) onCerrar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descripcion !== undefined && <DialogDescription>{descripcion}</DialogDescription>}
        </DialogHeader>
        <View className="gap-4">{children}</View>
        <MensajeError>{error}</MensajeError>
        {sinConexion && <Text variant="meta">Necesitas conexión a internet para guardar estos datos.</Text>}
        <Button loading={enviando} loadingText={etiquetaCarga} disabled={sinConexion} onPress={onEnviar}>
          {etiqueta}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
