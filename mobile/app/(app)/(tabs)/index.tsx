import { useRouter } from 'expo-router';
import { Camera, MailOpen, Sprout } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { PanelAdmin } from '@/components/admin/PanelAdmin';
import { AccionesPendientesCard } from '@/components/dashboard/AccionesPendientesCard';
import { AlertaRoyaCercanaCard } from '@/components/dashboard/AlertaRoyaCercanaCard';
import { BandejaResumenCard } from '@/components/dashboard/BandejaResumenCard';
import { ResumenPredioCard } from '@/components/dashboard/ResumenPredioCard';
import { RiesgoCard } from '@/components/dashboard/RiesgoCard';
import { HeaderAccion } from '@/components/HeaderAccion';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoPantalla } from '@/components/ui/encabezado-pantalla';
import { Select } from '@/components/ui/select';
import { SkeletonGrupo, SkeletonTarjeta } from '@/components/ui/skeleton';
import { alertasRecibidasVigentes } from '@/db/repositories/alertaRoya';
import { getAccionesPendientes, getConteosBandeja, getResumenPredio } from '@/db/repositories/dashboard';
import { listPredios } from '@/db/repositories/predios';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSincronizarAlEntrar } from '@/hooks/useSincronizarAlEntrar';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useRolGlobal } from '@/hooks/usePerfil';
import { useRiesgoClimatico } from '@/hooks/useRiesgoClimatico';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { cancelarAvisosHuerfanos } from '@/services/notificacionesRiesgo';

/**
 * Dashboard (Bloque 4): riesgo climático de roya amarilla del predio, resumen, acciones
 * pendientes (o la bandeja del agrónomo) y acceso rápido a la captura en terreno.
 *
 * UX Etapa B: esqueletos mientras carga (también al cambiar de predio, para no mostrar datos
 * del anterior), estado vacío con acción directa, error en lenguaje claro con «Reintentar» y
 * una sola acción principal en verde.
 *
 * Por rol: mientras el rol se lee, solo esqueleto (sin «+ Predio» ni captura, para no mostrar la
 * interfaz del agricultor a un agrónomo o admin); el `admin` ve el panel de administración.
 * Solo el agricultor tiene predios propios: el agrónomo no ve «+ Predio» y, sin predios
 * asignados, se le indica que espere la invitación de un agricultor.
 */
export default function InicioScreen() {
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { version, sincronizandoInicial } = useSync();
  useSincronizarAlEntrar();
  const { isOnline } = useNetworkStatus();
  const rol = useRolGlobal();
  const esAgronomo = rol === 'agronomo';
  const puedeCrearPredio = rol === 'agricultor';
  const [seleccion, setSeleccion] = useState<string | null>(null);

  // `version` cambia tras cada sincronización para refrescar los datos.
  const prediosQuery = useCallback(async () => {
    void version;
    return listPredios(db, userId);
  }, [db, userId, version]);
  const { state: predios, reload } = useLocalQuery(prediosQuery);
  const lista = predios.status === 'ready' ? predios.data : [];
  const predio = lista.find((p) => p.id === seleccion) ?? lista[0] ?? null;
  const esDueno = predio !== null && predio.user_id === userId;

  useEffect(() => {
    if (predios.status === 'ready') cancelarAvisosHuerfanos(predios.data.map((p) => p.id)).catch(() => undefined);
  }, [predios]);

  const detalleQuery = useCallback(async () => {
    void version;
    if (predio === null) return null;
    const ahora = new Date();
    return {
      predioId: predio.id,
      resumen: await getResumenPredio(db, userId, predio.id),
      acciones: await getAccionesPendientes(db, userId, predio.id, ahora),
      bandeja: esAgronomo ? await getConteosBandeja(db, userId) : null,
    };
  }, [db, userId, predio, esAgronomo, version]);
  const { state: detalle } = useLocalQuery(detalleQuery);
  // Solo los datos del predio elegido: al cambiar de predio, lo anterior no se muestra.
  const datos = detalle.status === 'ready' && detalle.data?.predioId === predio?.id ? detalle.data : null;

  // Alertas de roya cercana de todos los predios accesibles (no solo del elegido).
  const alertasQuery = useCallback(async () => {
    void version;
    return alertasRecibidasVigentes(db, userId);
  }, [db, userId, version]);
  const { state: alertas } = useLocalQuery(alertasQuery);

  const riesgo = useRiesgoClimatico(predio);

  if (rol === 'admin') {
    return (
      <View className="flex-1 bg-background">
        <EncabezadoPantalla titulo="Administración" />
        <PanelAdmin />
      </View>
    );
  }

  const header = (
    <EncabezadoPantalla
      titulo="Inicio"
      accion={
        puedeCrearPredio ? <HeaderAccion texto="+ Predio" onPress={() => router.push('/predios/nuevo')} /> : undefined
      }
    />
  );

  // Tras iniciar sesión, la primera descarga aún puede traer predios: esqueleto, no «Sin predios».
  if (
    rol === 'cargando' ||
    predios.status === 'loading' ||
    (sincronizandoInicial && predios.status === 'ready' && lista.length === 0)
  ) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <SkeletonGrupo className="p-4">
          <SkeletonTarjeta className="h-14 border-0 bg-muted p-0" />
          <SkeletonTarjeta />
          <SkeletonTarjeta />
        </SkeletonGrupo>
      </View>
    );
  }
  if (predios.status === 'error') {
    return (
      <View className="flex-1 bg-background">
        {header}
        <EmptyState
          pantallaCompleta
          tono="error"
          titulo="No pudimos leer tus predios"
          descripcion={mensajeAmigable(predios.message, 'leer')}
          accion={{ etiqueta: 'Reintentar', onPress: reload }}
        />
      </View>
    );
  }
  if (predio === null) {
    return (
      <View className="flex-1 bg-background">
        {header}
        <OfflineBanner />
        {puedeCrearPredio ? (
          <EmptyState
            pantallaCompleta
            icono={Sprout}
            titulo="Aún no tienes predios"
            descripcion="Regístralo para empezar; funciona sin conexión."
            accion={{ etiqueta: 'Crear mi primer predio', onPress: () => router.push('/predios/nuevo') }}
          />
        ) : (
          <EmptyState
            pantallaCompleta
            icono={MailOpen}
            titulo="Aún no tienes predios asignados"
            descripcion="Cuando un agricultor te invite a su predio y aceptes, lo verás aquí."
            accion={{ etiqueta: 'Ver invitaciones', onPress: () => router.push('/invitaciones'), variante: 'outline' }}
          />
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {header}
      <OfflineBanner />
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4">
        {lista.length > 1 && (
          <Select
            label="Predio"
            opciones={lista.map((p) => ({ value: p.id, label: p.nombre }))}
            value={predio.id}
            onChange={setSeleccion}
            testID="selector-predio"
          />
        )}
        {esDueno && (
          <Button
            size="lg"
            icono={Camera}
            onPress={() => router.push({ pathname: '/predios/[id]/observaciones/nueva', params: { id: predio.id } })}
            testID="nueva-captura"
          >
            Nueva captura en terreno
          </Button>
        )}
        {alertas.status === 'ready' && (
          <AlertaRoyaCercanaCard
            alertas={alertas.data}
            userId={userId}
            onInspeccionar={(id) => router.push({ pathname: '/predios/[id]/observaciones/nueva', params: { id } })}
          />
        )}
        <RiesgoCard estado={riesgo} online={isOnline} />
        <ResumenPredioCard predio={predio} resumen={datos?.resumen ?? null} />
        {esAgronomo &&
          (datos?.bandeja != null ? <BandejaResumenCard conteos={datos.bandeja} /> : datos === null && <SkeletonTarjeta />)}
        {esDueno && (datos !== null ? <AccionesPendientesCard acciones={datos.acciones} /> : <SkeletonTarjeta />)}
      </ScrollView>
    </View>
  );
}
