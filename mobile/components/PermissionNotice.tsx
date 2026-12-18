import { Linking } from 'react-native';

import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { Button } from '@/components/ui/button';
import { TEXTO_PERMISO, type PermisoEstado, type PermisoTipo } from '@/services/permissions';

/** Aviso cuando un permiso fue denegado; si está bloqueado, ofrece abrir Ajustes. */
export function PermissionNotice({ tipo, estado }: { tipo: PermisoTipo; estado: PermisoEstado | null }) {
  if (estado !== 'denegado' && estado !== 'bloqueado') return null;
  const texto = TEXTO_PERMISO[tipo];
  return (
    <AvisoEnLinea
      accessibilityRole="alert"
      accion={
        estado === 'bloqueado' ? (
          <Button variant="outline" onPress={() => void Linking.openSettings()}>
            Abrir ajustes
          </Button>
        ) : undefined
      }
    >
      {estado === 'bloqueado' ? texto.bloqueado : texto.motivo}
    </AvisoEnLinea>
  );
}
