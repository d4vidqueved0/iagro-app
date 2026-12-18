import { ShieldX, UserCheck, WifiOff } from 'lucide-react-native';
import { View } from 'react-native';

import { RechazoSolicitudDialog } from '@/components/admin/RechazoSolicitudDialog';
import { SolicitudCard } from '@/components/admin/SolicitudCard';
import { OfflineBanner } from '@/components/OfflineBanner';
import { EmptyState } from '@/components/ui/empty-state';
import { Lista, SeparadorLista } from '@/components/ui/lista';
import { SkeletonLista } from '@/components/ui/skeleton';
import { nombreSolicitante, useSolicitudesAdmin } from '@/hooks/pantallas/useSolicitudesAdmin';
import { useRolGlobal } from '@/hooks/usePerfil';
import { mensajeVisible } from '@/lib/mensajes';

/**
 * Solicitudes de agrónomos (solo admin, requiere conexión; CLAUDE.md §5.8). Lista las solicitudes
 * pendientes con los antecedentes para validarlas y permite aprobarlas (otorga el rol agrónomo)
 * o rechazarlas con un motivo opcional. Postgres vuelve a validar que el usuario sea admin.
 * Mientras el rol se lee (perfil aún sin cargar) solo hay esqueleto y no se llama a la RPC.
 */
export default function SolicitudesAdminScreen() {
  const rol = useRolGlobal();
  const { estado, enCurso, rechazando, cargar, aprobar, pedirRechazo, cancelarRechazo, confirmarRechazo } =
    useSolicitudesAdmin(rol === 'admin');

  if (rol === 'cargando') {
    return (
      <View className="flex-1 bg-background">
        <SkeletonLista filas={2} />
      </View>
    );
  }
  if (rol !== 'admin') {
    return (
      <EmptyState
        pantallaCompleta
        icono={ShieldX}
        titulo="Solo un administrador revisa las solicitudes"
      />
    );
  }

  return (
    <View className="flex-1 bg-background">
      <OfflineBanner />
      {estado.tipo === 'cargando' && <SkeletonLista filas={2} />}
      {estado.tipo === 'sin_red' && (
        <EmptyState
          pantallaCompleta
          icono={WifiOff}
          titulo="Sin señal de internet"
          descripcion="Revisar y resolver solicitudes requiere conexión a internet."
        />
      )}
      {estado.tipo === 'error' && (
        <EmptyState
          pantallaCompleta
          tono="error"
          titulo="No pudimos cargar las solicitudes"
          descripcion={mensajeVisible(estado.mensaje, 'enviar')}
          accion={{ etiqueta: 'Reintentar', onPress: () => void cargar() }}
        />
      )}
      {estado.tipo === 'listo' && estado.solicitudes.length === 0 && (
        <EmptyState
          pantallaCompleta
          icono={UserCheck}
          titulo="No hay solicitudes pendientes"
          descripcion="Aparecerán cuando un agricultor solicite el perfil de agrónomo."
        />
      )}
      {estado.tipo === 'listo' && estado.solicitudes.length > 0 && (
        <Lista
          data={estado.solicitudes}
          keyExtractor={(s) => s.usuario_id}
          extraData={enCurso}
          contentContainerClassName="p-4 pb-8"
          ItemSeparatorComponent={SeparadorLista}
          renderItem={({ item }) => (
            <SolicitudCard
              solicitud={item}
              enCurso={enCurso}
              onAprobar={() => void aprobar(item)}
              onRechazar={() => pedirRechazo(item)}
            />
          )}
        />
      )}
      {rechazando !== null && (
        <RechazoSolicitudDialog
          nombre={nombreSolicitante(rechazando)}
          onCerrar={cancelarRechazo}
          onContinuar={(motivo) => void confirmarRechazo(motivo)}
        />
      )}
    </View>
  );
}
