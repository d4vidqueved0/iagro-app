import { Clock, GraduationCap } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { SolicitudAgronomoDialog } from '@/components/cuenta/SolicitudAgronomoDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { paleta } from '@/lib/paleta';
import type { PerfilLocal } from '@/types/fase8';

/**
 * Rol profesional en Cuenta (solo agricultores). La solicitud no otorga el rol: queda en
 * revisión hasta que un administrador la aprueba (CLAUDE.md §5.8). Si la rechazó, se muestra el
 * motivo (cuando lo indicó) y se puede volver a postular.
 */
export function RolProfesionalSeccion({ perfil, onCambio }: { perfil: PerfilLocal; onCambio: () => void }) {
  const { isOffline } = useNetworkStatus();
  const [abierto, setAbierto] = useState(false);
  if (perfil.rol !== 'agricultor') return null;
  const estado = perfil.estado_solicitud_agronomo;
  if (estado === 'aprobada') return null; // El rol llega con la próxima descarga.

  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <View className="flex-row items-center gap-3">
        <GraduationCap size={22} color={paleta.primary} />
        <Text variant="tarjeta" className="flex-1">
          Rol profesional (Agrónomo)
        </Text>
      </View>
      {estado === 'pendiente' ? (
        <View className="gap-2" testID="solicitud-pendiente">
          <Badge variant="warning" icono={Clock} className="self-start">
            Solicitud en revisión
          </Badge>
          <Text variant="cuerpo">Un administrador validará tus antecedentes antes de habilitar el rol.</Text>
        </View>
      ) : (
        <>
          <Text variant="cuerpo">
            {estado === 'rechazada'
              ? 'Tu solicitud anterior no fue aprobada. Puedes enviarla de nuevo con antecedentes actualizados.'
              : '¿Eres ingeniero agrónomo? Solicita el perfil para dictaminar y prescribir en los predios que te asignen.'}
          </Text>
          {estado === 'rechazada' && perfil.motivo_rechazo_agronomo ? (
            <View testID="motivo-rechazo" className="gap-0.5 rounded-xl border border-border bg-muted px-3 py-2.5">
              <Text variant="meta">Motivo indicado por el administrador</Text>
              <Text variant="cuerpo" className="text-titulo">
                {perfil.motivo_rechazo_agronomo}
              </Text>
            </View>
          ) : null}
          {isOffline && <Text variant="meta">La solicitud requiere conexión a internet.</Text>}
          <Button variant="outline" disabled={isOffline} onPress={() => setAbierto(true)}>
            {estado === 'rechazada' ? 'Volver a postular' : 'Solicitar perfil de Agrónomo'}
          </Button>
        </>
      )}
      {abierto && (
        <SolicitudAgronomoDialog
          abierto
          onCerrar={() => setAbierto(false)}
          telefonoInicial={perfil.telefono ?? ''}
          onEnviada={() => {
            setAbierto(false);
            onCambio();
          }}
        />
      )}
    </View>
  );
}
