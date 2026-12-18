/**
 * Inicio del administrador (rol de gestión pura, CLAUDE.md §5.8): sin predios, captura ni riesgo.
 * Muestra cuántas solicitudes de agrónomo esperan resolución y lleva directo a revisarlas. La lista
 * y la resolución son RPC en línea: sin red se avisa y el contador no se muestra.
 */
import { useRouter } from 'expo-router';
import { Hourglass, ShieldCheck, WifiOff } from 'lucide-react-native';
import { ScrollView } from 'react-native';

import { OfflineBanner } from '@/components/OfflineBanner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dato } from '@/components/ui/dato';
import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { Text } from '@/components/ui/text';
import { useContadorSolicitudesAdmin } from '@/hooks/pantallas/useSolicitudesAdmin';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export function PanelAdmin() {
  const router = useRouter();
  const { isOffline } = useNetworkStatus();
  const pendientes = useContadorSolicitudesAdmin(true);
  return (
    <>
      <OfflineBanner />
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4" testID="panel-admin">
        <Card>
          <CardHeader>
            <CardTitle>Solicitudes de agrónomos</CardTitle>
            <Text variant="meta">Valida los antecedentes antes de otorgar el perfil profesional.</Text>
          </CardHeader>
          <CardContent className="gap-3">
            <Dato
              valor={pendientes ?? '—'}
              rotulo="Pendientes"
              icono={Hourglass}
              tono={pendientes !== null && pendientes > 0 ? 'aviso' : 'neutro'}
            />
            <Button
              size="lg"
              icono={ShieldCheck}
              onPress={() => router.push('/admin/solicitudes')}
              testID="abrir-solicitudes-admin"
            >
              Revisar solicitudes
            </Button>
          </CardContent>
        </Card>
        {isOffline && (
          <AvisoEnLinea icono={WifiOff} titulo="Sin señal de internet">
            Revisar y resolver solicitudes requiere conexión a internet.
          </AvisoEnLinea>
        )}
      </ScrollView>
    </>
  );
}
