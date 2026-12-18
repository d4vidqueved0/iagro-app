/**
 * Vista 3D del predio (Fase 7 y Bloque 2): MapLibre con `pitch` inclinado y `fill-extrusion`
 * cuya altura y color codifican el estado orientativo de cada subparcela, sobre la cartografía
 * base embebida (OpenFreeMap con red; fondo liso sin red). Etiquetas y marcador del predio como
 * vistas RN (`Marker`). Muestra la ubicación del usuario y centra en ella si el predio no tiene
 * datos geográficos. Debe montarse dentro de `MapaSeguro`.
 *
 * El LÍMITE del predio va plano y neutro (borde punteado, relleno muy tenue), debajo de las
 * subparcelas: no tiene estado del cultivo ni se puede seleccionar.
 */
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  UserLocation,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import { featureCollection, feature } from '@turf/helpers';
import type { Polygon } from 'geojson';
import { MapPin } from 'lucide-react-native';
import { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { BotonUbicacion, posicionUsuario, ZOOM_USUARIO } from '@/components/mapa/BotonUbicacion';
import { useEtiquetasSinChoque } from '@/hooks/useEtiquetasSinChoque';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';
import { subparcelaQueContiene } from '@/services/geo/asignacion';
import { textoEstado } from '@/services/geo/estadoSubparcela';
import {
  CENTRO_POR_DEFECTO,
  centroDe,
  COLOR_LIMITE,
  COLOR_SELECCION,
  coleccionSubparcelas,
  limites,
  type SubparcelaMapa,
} from '@/services/geo/estiloMapa';
import { ESTILO_MAPA } from '@/services/geo/estiloBase';
import { formatearHectareas } from '@/services/geo/poligono';
import type { PosicionGeo } from '@/types/forms';

/** `style` del `<Map>` de MapLibre (excepción de CLAUDE.md §5.9: no admite `className`). */
const ESTILO_CONTENEDOR = { flex: 1 } as const;
const PITCH_3D = 60;
const ZOOM_PREDIO = 16;
/** Pin del predio elevado sobre la etiqueta centrada de la subparcela (~34 px de alto). */
const OFFSET_PIN_PREDIO: [number, number] = [0, -20];

interface MapaPredio3DProps {
  subparcelas: readonly SubparcelaMapa[];
  /** Límite del predio (null solo en predios antiguos). */
  limite: Polygon | null;
  seleccionadaId: string | null;
  onSeleccionar: (id: string | null) => void;
  ubicacionPredio: PosicionGeo | null;
  mostrarUsuario: boolean;
}

export function MapaPredio3D({
  subparcelas,
  limite,
  seleccionadaId,
  onSeleccionar,
  ubicacionPredio,
  mostrarUsuario,
}: MapaPredio3DProps) {
  const datos = useMemo(() => coleccionSubparcelas(subparcelas, seleccionadaId), [subparcelas, seleccionadaId]);
  const bounds = useMemo(
    () => limites([...(limite !== null ? [limite] : []), ...subparcelas.map((s) => s.geometria)]),
    [limite, subparcelas],
  );
  const contornoLimite = useMemo(() => featureCollection(limite !== null ? [feature(limite, {})] : []), [limite]);
  const etiquetas = useMemo(
    () => subparcelas.map((s) => ({ s, centro: centroDe(s.geometria) })),
    [subparcelas],
  );
  const camara = useRef<CameraRef>(null);
  // Sin superponerse: primero la seleccionada, luego las subparcelas más grandes.
  const posiciones = useMemo(
    () =>
      etiquetas.map(({ s, centro }) => ({
        id: s.id,
        lngLat: [centro[0], centro[1]] as [number, number],
        prioridad: s.id === seleccionadaId ? Number.MAX_SAFE_INTEGER : s.area_hectareas,
      })),
    [etiquetas, seleccionadaId],
  );
  const { mapa, visibles, recalcular, alMedir, alCargarMapa } = useEtiquetasSinChoque(posiciones);
  const sinDatosGeo = bounds === null && ubicacionPredio === null;

  // Predio sin coordenadas ni subparcelas: centrar en el GPS del usuario (una vez al montar).
  useEffect(() => {
    if (!sinDatosGeo || !mostrarUsuario) return;
    let vigente = true;
    posicionUsuario()
      .then((pos) => {
        if (vigente && typeof pos !== 'string') {
          camara.current?.flyTo({ center: [pos[0], pos[1]], zoom: ZOOM_USUARIO, duration: 0 });
        }
      })
      .catch(() => undefined); // Sin GPS se queda en el centro por defecto.
    return () => {
      vigente = false;
    };
  }, [sinDatosGeo, mostrarUsuario]);

  return (
    <View className="flex-1">
      <Map
        ref={mapa}
        onDidFinishLoadingMap={alCargarMapa}
        onRegionDidChange={() => void recalcular()}
        style={ESTILO_CONTENEDOR}
        mapStyle={ESTILO_MAPA}
        logo={false}
        attribution={false}
        compass
        touchPitch
        onPress={(e) => {
          const [lng, lat] = e.nativeEvent.lngLat;
          onSeleccionar(subparcelaQueContiene({ lng, lat }, subparcelas));
        }}
      >
        {bounds !== null ? (
          <Camera
            ref={camara}
            bounds={bounds}
            pitch={PITCH_3D}
            padding={{ top: 60, bottom: 60, left: 40, right: 40 }}
            duration={0}
          />
        ) : (
          <Camera
            ref={camara}
            center={[...(ubicacionPredio ?? CENTRO_POR_DEFECTO)]}
            zoom={ubicacionPredio !== null ? ZOOM_PREDIO : 6}
            pitch={PITCH_3D}
            duration={0}
          />
        )}

        <GeoJSONSource id="limite-predio" data={contornoLimite}>
          <Layer id="limite-relleno" type="fill" paint={{ 'fill-color': COLOR_LIMITE, 'fill-opacity': 0.06 }} />
          <Layer
            id="limite-borde"
            type="line"
            paint={{ 'line-color': COLOR_LIMITE, 'line-width': 2, 'line-dasharray': [2, 1.5] }}
          />
        </GeoJSONSource>

        <GeoJSONSource id="subparcelas" data={datos}>
          <Layer
            id="subparcelas-extrusion"
            type="fill-extrusion"
            paint={{
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-height': ['get', 'altura'],
              'fill-extrusion-base': 0,
              'fill-extrusion-opacity': 0.85,
            }}
          />
          <Layer
            id="subparcelas-contorno"
            type="line"
            paint={{ 'line-color': '#FFFFFF', 'line-width': 1.5 }}
          />
          <Layer
            id="subparcelas-seleccion"
            type="line"
            filter={['==', ['get', 'seleccionada'], true]}
            paint={{ 'line-color': COLOR_SELECCION, 'line-width': 4 }}
          />
        </GeoJSONSource>

        {etiquetas.map(({ s, centro }) => {
          // Una etiqueta que chocaría queda transparente (se sigue midiendo) y fuera del lector de
          // pantalla; al seleccionar su subparcela pasa a tener prioridad y aparece.
          const oculta = visibles !== null && !visibles.has(s.id);
          return (
            <Marker key={s.id} id={`etiqueta-${s.id}`} lngLat={[centro[0], centro[1]]} anchor="center">
              <View
                className={cn(
                  'max-w-[200px] rounded-md border border-border bg-white/90 px-1.5 py-0.5',
                  s.id === seleccionadaId && 'border-2 border-foreground',
                  oculta && 'opacity-0',
                )}
                pointerEvents="none"
                importantForAccessibility={oculta ? 'no-hide-descendants' : 'auto'}
                onLayout={(e) => alMedir(s.id, e)}
              >
                <Text className="text-xs font-bold text-foreground" numberOfLines={1}>
                  {s.nombre}
                </Text>
                {/* Hasta 2 líneas: «Compatible con roya amarilla» ya no se corta. */}
                <Text className="text-[11px] text-muted-foreground" numberOfLines={2}>
                  {formatearHectareas(s.area_hectareas)} · {textoEstado(s.estado)}
                </Text>
              </View>
            </Marker>
          );
        })}

        {ubicacionPredio !== null && (
          // Elevado ~20 px: la etiqueta de la subparcela va centrada en el polígono y el pin no
          // debe tapar su nombre.
          <Marker
            id="predio"
            lngLat={[ubicacionPredio[0], ubicacionPredio[1]]}
            anchor="bottom"
            offset={OFFSET_PIN_PREDIO}
          >
            <View accessible accessibilityLabel="Ubicación del predio" pointerEvents="none">
              <MapPin size={30} color={paleta.primary} fill={paleta.card} />
            </View>
          </Marker>
        )}

        {mostrarUsuario && <UserLocation accuracy />}
      </Map>
      {mostrarUsuario && <BotonUbicacion camara={camara} />}
    </View>
  );
}
