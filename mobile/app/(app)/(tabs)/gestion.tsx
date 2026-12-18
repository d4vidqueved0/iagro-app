import { useRouter } from 'expo-router';
import { BookOpenCheck, FlaskConical, Inbox, type LucideIcon } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { FiltrosGestion } from '@/components/gestion/FiltrosGestion';
import { OfflineBanner } from '@/components/OfflineBanner';
import { TarjetaPlaguicida } from '@/components/revision/DatosPlaguicida';
import { ItemCola } from '@/components/revision/ItemCola';
import { TratamientoFila } from '@/components/TratamientosList';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoPantalla } from '@/components/ui/encabezado-pantalla';
import { Lista, SeparadorLista } from '@/components/ui/lista';
import { Segmentos } from '@/components/ui/segmentos';
import { SkeletonLista } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { alertasRecibidasVigentes } from '@/db/repositories/alertaRoya';
import { listBandejaRevision } from '@/db/repositories/bandeja';
import { listPrescribibles } from '@/db/repositories/catalogo';
import { listTratamientosAccesibles, type TratamientoConPredio } from '@/db/repositories/pestanas';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSincronizarAlEntrar } from '@/hooks/useSincronizarAlEntrar';
import { useTirarParaActualizar } from '@/hooks/useTirarParaActualizar';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useRolGlobal } from '@/hooks/usePerfil';
import { useSync } from '@/hooks/useSync';
import { mensajeAmigable } from '@/lib/mensajes';
import { tituloGestion } from '@/lib/navegacion';
import { filtrarCatalogo, filtrarTratamientos, type FiltroEstadoTratamiento } from '@/services/filtroTratamientos';
import { filasCola, resumenCola, type FilaCola } from '@/services/prioridadBandeja';
import type { PlaguicidaSag } from '@/types/fase8';

type Seccion = 'bandeja' | 'catalogo' | 'tratamientos';

const ETIQUETA_SECCION: Record<Seccion, string> = {
  bandeja: 'Bandeja',
  catalogo: 'Catálogo SAG',
  tratamientos: 'Tratamientos',
};

type Fila =
  | { tipo: 'bandeja'; id: string; dato: FilaCola }
  | { tipo: 'catalogo'; id: string; dato: PlaguicidaSag }
  | { tipo: 'tratamientos'; id: string; dato: TratamientoConPredio };

const VACIO: Record<Seccion, { titulo: string; descripcion: string; icono: LucideIcon; actualizar: boolean }> = {
  bandeja: {
    titulo: 'Nada por revisar',
    descripcion: 'Las observaciones nuevas llegan al sincronizar.',
    icono: Inbox,
    actualizar: true,
  },
  catalogo: {
    titulo: 'Catálogo SAG sin descargar',
    descripcion: 'Actualiza con conexión para descargarlo.',
    icono: BookOpenCheck,
    actualizar: true,
  },
  tratamientos: {
    titulo: 'Sin tratamientos vigentes',
    descripcion: 'Aquí verás lo que prescriba tu agrónomo.',
    icono: FlaskConical,
    actualizar: false,
  },
};

/**
 * Pestaña Gestión (Bloque 1). Agricultor: tratamientos vigentes (`prescrito` / `aplicado`).
 * Agrónomo: cola de revisión (Mejoras V3: grupos, prioridad y días de espera; ver
 * `services/prioridadBandeja.ts`), catálogo SAG de solo lectura y tratamientos de sus predios.
 * UX Etapa C: control segmentado, esqueleto al cargar y al cambiar de sección, estados vacíos
 * con «Actualizar datos», deslizar hacia abajo sincroniza y errores en lenguaje claro.
 * Mientras el rol se lee solo hay esqueleto: el agrónomo no ve antes la sección del agricultor.
 */
export default function GestionScreen() {
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { version, sincronizandoInicial, sincronizar } = useSync();
  useSincronizarAlEntrar();
  const { isOnline } = useNetworkStatus();
  const tirar = useTirarParaActualizar();
  const rol = useRolGlobal();
  const esAgronomo = rol === 'agronomo';
  const [elegida, setElegida] = useState<Seccion>('bandeja');
  const seccion: Seccion = esAgronomo ? elegida : 'tratamientos';

  const query = useCallback(async (): Promise<Fila[]> => {
    void version;
    switch (seccion) {
      case 'bandeja': {
        const ahora = new Date();
        const alertas = await alertasRecibidasVigentes(db, userId, ahora);
        const cola = filasCola(await listBandejaRevision(db, userId), new Set(alertas.map((a) => a.predio_id)), ahora);
        return cola.map((dato) => ({ tipo: 'bandeja', id: dato.id, dato }));
      }
      case 'catalogo':
        return (await listPrescribibles(db)).map((dato) => ({ tipo: 'catalogo', id: dato.id, dato }));
      case 'tratamientos':
        return (await listTratamientosAccesibles(db, userId)).map((dato) => ({ tipo: 'tratamientos', id: dato.id, dato }));
    }
  }, [db, userId, version, seccion]);
  const { state, reload } = useLocalQuery(query);
  // Al cambiar de sección, las filas anteriores no se muestran bajo la sección nueva.
  const todas = state.status === 'ready' && state.data.every((f) => f.tipo === seccion) ? state.data : null;
  const vacio = VACIO[seccion];

  // Búsqueda (catálogo y tratamientos) y filtro por estado (tratamientos; por defecto, vigentes).
  const [texto, setTexto] = useState('');
  const [estadoTrat, setEstadoTrat] = useState<FiltroEstadoTratamiento>('vigentes');
  const conBusqueda = seccion !== 'bandeja';
  const resumen = seccion === 'bandeja' && todas !== null ? resumenCola(todas.flatMap((f) => (f.tipo === 'bandeja' ? [f.dato] : []))) : null;
  const filas = useMemo((): Fila[] | null => {
    if (todas === null) return null;
    if (seccion === 'tratamientos') {
      const lista = todas.flatMap((f) => (f.tipo === 'tratamientos' ? [f.dato] : []));
      return filtrarTratamientos(lista, { texto, estado: estadoTrat }).map((dato) => ({ tipo: 'tratamientos', id: dato.id, dato }));
    }
    if (seccion === 'catalogo') {
      const lista = todas.flatMap((f) => (f.tipo === 'catalogo' ? [f.dato] : []));
      return filtrarCatalogo(lista, texto).map((dato) => ({ tipo: 'catalogo', id: dato.id, dato }));
    }
    return todas;
  }, [todas, seccion, texto, estadoTrat]);
  // Hay datos, pero el filtro los oculta todos: «Sin resultados», no el vacío de la sección.
  const sinResultados = todas !== null && todas.length > 0 && filas !== null && filas.length === 0;
  const cambiarSeccion = (s: Seccion): void => {
    setElegida(s);
    setTexto('');
  };

  // Sin banner legal en listas (skill §4): el texto completo vive en Cuenta → Avisos legales.
  const encabezado = (
    <View>
      {esAgronomo && (
        <View className="pb-3">
          <Segmentos
            opciones={(Object.keys(ETIQUETA_SECCION) as Seccion[]).map((s) => ({ valor: s, etiqueta: ETIQUETA_SECCION[s] }))}
            valor={seccion}
            onCambiar={cambiarSeccion}
          />
        </View>
      )}
      {resumen !== null && (
        <Text variant="etiqueta" className="pb-1">
          {resumen}
        </Text>
      )}
      {conBusqueda && (
        <FiltrosGestion
          texto={texto}
          onTexto={setTexto}
          placeholder={seccion === 'catalogo' ? 'Buscar producto, ingrediente o N° SAG' : 'Buscar producto, ingrediente o predio'}
          estado={seccion === 'tratamientos' ? estadoTrat : undefined}
          onEstado={seccion === 'tratamientos' ? setEstadoTrat : undefined}
        />
      )}
    </View>
  );

  if (rol === 'cargando') {
    return (
      <View className="flex-1 bg-background">
        <EncabezadoPantalla titulo="Gestión" />
        <SkeletonLista filas={3} />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <EncabezadoPantalla titulo={tituloGestion(esAgronomo)} />
      <OfflineBanner />
      {state.status === 'error' ? (
        <EmptyState
          pantallaCompleta
          tono="error"
          titulo="No pudimos leer estos datos"
          descripcion={mensajeAmigable(state.message, 'leer')}
          accion={{ etiqueta: 'Reintentar', onPress: reload }}
        />
      ) : (
        <Lista<Fila>
          data={filas ?? []}
          keyExtractor={(f) => `${f.tipo}:${f.id}`}
          getItemType={(f) => f.tipo}
          contentContainerClassName="p-4"
          ItemSeparatorComponent={SeparadorLista}
          ListHeaderComponent={encabezado}
          // El indicador gira solo si el usuario tiró la lista (no en sincronizaciones automáticas).
          refreshing={tirar.refreshing}
          onRefresh={tirar.onRefresh}
          ListEmptyComponent={
            // Esqueleto también durante la primera descarga tras iniciar sesión (no un falso vacío).
            filas === null || sincronizandoInicial ? (
              <SkeletonLista filas={3} className="px-0 py-0" />
            ) : sinResultados ? (
              <EmptyState
                icono={vacio.icono}
                titulo="Sin resultados"
                descripcion="Prueba con otra palabra u otro estado."
                accion={{
                  etiqueta: 'Limpiar búsqueda',
                  onPress: () => {
                    setTexto('');
                    setEstadoTrat('vigentes');
                  },
                  variante: 'outline',
                }}
              />
            ) : (
              <EmptyState
                icono={vacio.icono}
                titulo={vacio.titulo}
                descripcion={vacio.descripcion}
                accion={
                  vacio.actualizar && isOnline
                    ? { etiqueta: 'Actualizar datos', onPress: () => void sincronizar(), variante: 'outline' }
                    : undefined
                }
              />
            )
          }
          renderItem={({ item: f }) => {
            switch (f.tipo) {
              case 'bandeja':
                return <ItemCola fila={f.dato} onAbrir={(id) => router.push({ pathname: '/observaciones/[id]', params: { id } })} />;
              case 'catalogo':
                return <TarjetaPlaguicida producto={f.dato} />;
              case 'tratamientos':
                return <TratamientoFila tratamiento={f.dato} predio={f.dato.predio_nombre} />;
            }
          }}
        />
      )}
    </View>
  );
}
