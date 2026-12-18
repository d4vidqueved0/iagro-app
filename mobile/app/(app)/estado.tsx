import { useCallback } from 'react';
import { ScrollView, View } from 'react-native';

import { OfflineBanner } from '@/components/OfflineBanner';
import { SyncErrorList } from '@/components/SyncErrorList';
import { SyncStatusBar } from '@/components/SyncStatusBar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FilaDato } from '@/components/ui/fila-dato';
import { MensajeError } from '@/components/ui/mensaje-error';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { getDiagnostico } from '@/db/repositories/meta';
import { useAuth, useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';

/**
 * Diagnóstico de la base local: verifica SQLCipher y el esquema espejo. Es la única pantalla
 * que muestra nombres técnicos (tablas, versión de cifrado), pensada para soporte.
 * UX Etapa C: sincronización primero, esqueleto al cargar y errores en lenguaje claro.
 */
export default function EstadoScreen() {
  const { db, cipherVersion } = useDatabase();
  const userId = useUserId();
  const { session } = useAuth();

  const { version } = useSync();
  const query = useCallback(async () => {
    void version;
    return getDiagnostico(db);
  }, [db, version]);
  const { state } = useLocalQuery(query);

  return (
    <View className="flex-1 bg-background">
      <OfflineBanner />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        <SyncStatusBar />
        <SyncErrorList />
        <Card>
          <CardHeader>
            <CardTitle>Base local cifrada</CardTitle>
            <Text variant="meta">Datos para soporte técnico</Text>
          </CardHeader>
          <CardContent className="gap-0">
            <FilaDato disposicion="lineal" seleccionable etiqueta="Cifrado (SQLCipher)" valor={cipherVersion} />
            <FilaDato disposicion="lineal" seleccionable etiqueta="Usuario" valor={session?.user.email ?? userId} ultima={state.status !== 'ready'} />
            {state.status === 'ready' && (
              <FilaDato disposicion="lineal" seleccionable etiqueta="Versión de esquema local" valor={String(state.data.schemaVersion)} ultima />
            )}
          </CardContent>
        </Card>
        {state.status === 'loading' && <Skeleton className="h-40 w-full rounded-2xl" />}
        {state.status === 'ready' && (
          <Card>
            <CardHeader>
              <CardTitle>Registros por tabla</CardTitle>
            </CardHeader>
            <CardContent className="gap-0">
              {Object.entries(state.data.conteos).map(([tabla, n], i, todas) => (
                <FilaDato key={tabla} disposicion="lineal" seleccionable etiqueta={tabla} valor={String(n)} ultima={i === todas.length - 1} />
              ))}
            </CardContent>
          </Card>
        )}
        {state.status === 'error' && <MensajeError>{mensajeAmigable(state.message, 'leer')}</MensajeError>}
      </ScrollView>
    </View>
  );
}
