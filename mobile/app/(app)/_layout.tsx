import { Stack } from 'expo-router';

import { useAvisosRiesgo } from '@/hooks/useAvisosRiesgo';
import { CicloMapaProvider } from '@/hooks/useCicloMapa';
import { useContentStyle } from '@/hooks/useContentStyle';
import { useLimpiezaArchivos } from '@/hooks/useLimpiezaArchivos';
import { OPCIONES_HEADER } from '@/lib/opcionesHeader';
import { SyncProvider } from '@/hooks/useSync';
import { paleta } from '@/lib/paleta';

export default function AppLayout() {
  useLimpiezaArchivos();
  useAvisosRiesgo();
  const contentStyle = useContentStyle();
  return (
    <SyncProvider>
      {/* Ciclo de vida del mapa 3D: se pausa antes de abrir la cámara (CLAUDE.md §5.7). */}
      <CicloMapaProvider>
        <Stack screenOptions={{ ...OPCIONES_HEADER, contentStyle }}>
          {/* Pestañas (Bloque 1). Sin el relleno inferior de `contentStyle`: la barra de pestañas
              ya reserva el área de la barra del sistema. Todo lo demás queda fuera de las
              pestañas para ocultarlas (skill agritech-ui-design). */}
          <Stack.Screen
            name="(tabs)"
            options={{ headerShown: false, contentStyle: { backgroundColor: paleta.background } }}
          />
          <Stack.Screen name="predios/nuevo" options={{ title: 'Nuevo predio' }} />
          <Stack.Screen name="predios/[id]/index" options={{ title: 'Predio' }} />
          <Stack.Screen name="predios/[id]/editar" options={{ title: 'Editar predio' }} />
          <Stack.Screen name="predios/[id]/mapa" options={{ title: 'Mapa 3D' }} />
          <Stack.Screen name="predios/[id]/limite" options={{ title: 'Límite del predio' }} />
          <Stack.Screen
            name="predios/[id]/subparcelas/nueva"
            options={{ title: 'Nueva subparcela' }}
          />
          <Stack.Screen
            name="predios/[id]/observaciones/nueva"
            options={{ title: 'Nueva observación' }}
          />
          <Stack.Screen name="predios/[id]/profesionales" options={{ title: 'Profesionales' }} />
          <Stack.Screen name="observaciones/[id]/index" options={{ title: 'Observación' }} />
          <Stack.Screen
            name="observaciones/[id]/editar"
            options={{ title: 'Editar observación' }}
          />
          <Stack.Screen name="observaciones/[id]/prescribir" options={{ title: 'Prescribir tratamiento' }} />
          <Stack.Screen name="invitaciones" options={{ title: 'Invitaciones' }} />
          <Stack.Screen name="admin/solicitudes" options={{ title: 'Solicitudes de agrónomos' }} />
          <Stack.Screen name="subparcelas/[id]" options={{ title: 'Editar subparcela' }} />
          <Stack.Screen name="tratamientos/[id]/index" options={{ title: 'Tratamiento' }} />
          <Stack.Screen name="tratamientos/[id]/seguimiento" options={{ title: 'Seguimiento del tratamiento' }} />
          <Stack.Screen name="estado" options={{ title: 'Estado local' }} />
        </Stack>
      </CicloMapaProvider>
    </SyncProvider>
  );
}
