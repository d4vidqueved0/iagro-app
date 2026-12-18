import { useRouter } from 'expo-router';
import { BellDot, Leaf, SearchX } from 'lucide-react-native';
import { View } from 'react-native';

import { FiltrosGestion } from '@/components/gestion/FiltrosGestion';
import { textoCultivo } from '@/components/observacion/TarjetaCultivo';
import { TarjetaObservacion } from '@/components/observacion/TarjetaObservacion';
import { OfflineBanner } from '@/components/OfflineBanner';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoPantalla } from '@/components/ui/encabezado-pantalla';
import { Lista, SeparadorLista } from '@/components/ui/lista';
import { Segmentos } from '@/components/ui/segmentos';
import { SkeletonLista } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { useHistorialObservaciones } from '@/hooks/pantallas/useHistorialObservaciones';
import { useSincronizarAlEntrar } from '@/hooks/useSincronizarAlEntrar';
import { useSync } from '@/hooks/useSync';
import { useTirarParaActualizar } from '@/hooks/useTirarParaActualizar';
import { mensajeAmigable } from '@/lib/mensajes';
import { plural } from '@/lib/plural';
import {
  ETIQUETA_FILTRO_OBSERVACION,
  type FilaHistorial,
  type FiltroEstadoObservacion,
} from '@/services/filtroObservaciones';

const OPCIONES_ESTADO = (Object.keys(ETIQUETA_FILTRO_OBSERVACION) as FiltroEstadoObservacion[]).map((e) => ({
  valor: e,
  etiqueta: ETIQUETA_FILTRO_OBSERVACION[e],
}));

/**
 * Pestaña Observaciones = HISTORIAL para consultar (Mejoras V3). La cola de trabajo del agrónomo
 * vive en Gestión → Bandeja. Aquí: búsqueda por predio, subparcela o notas; filtro por estado
 * (todas, en revisión, con dictamen, por enviar); agrupado por mes, y para el dueño, «Dictamen
 * nuevo» en lo que aún no abrió. Cada tarjeta muestra el estado de red y el profesional
 * (CLAUDE.md §5.9). Esqueleto al cargar y deslizar hacia abajo sincroniza (UX Etapa C).
 */
export default function ObservacionesScreen() {
  const router = useRouter();
  const { sincronizandoInicial } = useSync();
  useSincronizarAlEntrar();
  const tirar = useTirarParaActualizar();
  const h = useHistorialObservaciones();
  const { state, filas } = h;

  const nuevos = h.dictamenNuevo.size;
  const subtitulo =
    h.total === 0
      ? 'Historial de todos tus predios'
      : nuevos > 0
        ? `${plural(h.total, 'observación', 'observaciones')} · ${plural(nuevos, 'dictamen nuevo', 'dictámenes nuevos')}`
        : `${plural(h.total, 'observación', 'observaciones')} en tus predios`;
  const sinResultados = h.total > 0 && filas !== null && filas.length === 0;

  const encabezado =
    h.total > 0 ? (
      <View className="pb-1">
        <FiltrosGestion texto={h.texto} onTexto={h.setTexto} placeholder="Buscar predio, subparcela o notas" />
        <Segmentos opciones={OPCIONES_ESTADO} valor={h.estado} onCambiar={h.setEstado} className="mb-3" />
      </View>
    ) : null;

  return (
    <View className="flex-1 bg-background">
      <EncabezadoPantalla titulo="Observaciones" subtitulo={subtitulo} />
      <OfflineBanner />
      {/* Tras iniciar sesión, la primera descarga aún puede traer datos: esqueleto, no vacío. */}
      {state.status === 'loading' || (sincronizandoInicial && h.total === 0 && state.status === 'ready') ? (
        <SkeletonLista filas={4} />
      ) : state.status === 'error' ? (
        <EmptyState
          pantallaCompleta
          tono="error"
          titulo="No pudimos leer tus observaciones"
          descripcion={mensajeAmigable(state.message, 'leer')}
          accion={{ etiqueta: 'Reintentar', onPress: h.reload }}
        />
      ) : (
        <Lista<FilaHistorial>
          data={filas ?? []}
          keyExtractor={(f) => f.id}
          getItemType={(f) => f.tipo}
          contentContainerClassName="p-4"
          ItemSeparatorComponent={SeparadorLista}
          ListHeaderComponent={encabezado}
          // El indicador gira solo si el usuario tiró la lista (no en sincronizaciones automáticas).
          refreshing={tirar.refreshing}
          onRefresh={tirar.onRefresh}
          ListEmptyComponent={
            sinResultados ? (
              <EmptyState
                icono={SearchX}
                titulo="Sin resultados"
                descripcion="Prueba con otra palabra u otro estado."
                accion={{ etiqueta: 'Limpiar filtros', onPress: h.limpiar, variante: 'outline' }}
              />
            ) : (
              <EmptyState
                icono={Leaf}
                titulo="Aún no hay observaciones"
                descripcion="Registra la primera desde un predio."
                accion={{ etiqueta: 'Ir a mis predios', onPress: () => router.navigate('/') }}
              />
            )
          }
          renderItem={({ item: f }) =>
            f.tipo === 'mes' ? (
              <View className="flex-row items-baseline justify-between pt-2">
                <Text variant="seccion">{f.titulo}</Text>
                <Text variant="meta">{plural(f.cantidad, 'observación', 'observaciones')}</Text>
              </View>
            ) : (
              <TarjetaObservacion
                predio={f.dato.predio_nombre}
                fecha={f.dato.fecha_observacion}
                notas={f.dato.notas}
                revision={f.dato.estado_revision}
                sync={f.dato.sync_status}
                cultivo={textoCultivo(
                  f.dato.subparcela_nombre !== null && f.dato.subparcela_area_hectareas !== null
                    ? { nombre: f.dato.subparcela_nombre, area_hectareas: f.dato.subparcela_area_hectareas }
                    : null,
                  f.dato.variedad_trigo_snap,
                )}
                claseIa={f.dato.clase_ia}
                chips={h.dictamenNuevo.has(f.dato.id) ? [{ texto: 'Dictamen nuevo', variante: 'default', icono: BellDot }] : undefined}
                onPress={() => router.push({ pathname: '/observaciones/[id]', params: { id: f.dato.id } })}
              />
            )
          }
        />
      )}
    </View>
  );
}
