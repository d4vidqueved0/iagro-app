/**
 * Mapa 2D del editor de subparcelas: dibuja la forma en edición y, como referencia, las demás
 * subparcelas del predio, sobre la cartografía base embebida. Tocar el mapa centra la forma ahí;
 * con `forma`, encima van los tiradores para estirarla, girarla y moverla con el dedo
 * (`TiradoresRectangulo`). El botón de ubicación centra la vista en el GPS. Debe montarse dentro
 * de `MapaSeguro`.
 */
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  UserLocation,
  type CameraRef,
  type MapRef,
  type ViewState,
} from '@maplibre/maplibre-react-native';
import { featureCollection, feature } from '@turf/helpers';
import type { Polygon } from 'geojson';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

import { BotonUbicacion } from '@/components/mapa/BotonUbicacion';
import { TiradoresRectangulo, type AccionesForma } from '@/components/mapa/TiradoresRectangulo';

import { ESTILO_MAPA } from '@/services/geo/estiloBase';
import { aFeature } from '@/services/geo/poligono';
import type { Vista } from '@/services/geo/pantalla';
import {
  COLOR_EDICION,
  COLOR_LIMITE,
  COLOR_REFERENCIA,
  coleccionEdicion,
  limites,
} from '@/services/geo/estiloMapa';
import type { SubparcelaGeo } from '@/services/geo/solape';
import type { PosicionGeo } from '@/types/forms';

/** `style` del `<Map>` de MapLibre (excepción de CLAUDE.md §5.9: no admite `className`). */
const ESTILO_CONTENEDOR = { flex: 1 } as const;
const MARGEN = { top: 40, bottom: 40, left: 40, right: 40 };

interface EditorPoligonoProps {
  vertices: readonly PosicionGeo[];
  existentes: readonly SubparcelaGeo[];
  /** Límite del predio (referencia neutra, punteada). Al editar el propio límite, null. */
  limite?: Polygon | null;
  onTocar: (p: PosicionGeo) => void;
  mostrarUsuario: boolean;
  /** Rectángulo en edición y sus acciones: muestra los tiradores sobre el mapa. */
  forma?: AccionesForma;
}

export function EditorPoligono({ vertices, existentes, limite = null, onTocar, mostrarUsuario, forma }: EditorPoligonoProps) {
  const contornoLimite = useMemo(() => featureCollection(limite !== null ? [feature(limite, {})] : []), [limite]);
  const edicion = useMemo(() => coleccionEdicion(vertices), [vertices]);
  const referencia = useMemo(
    () => featureCollection(existentes.map((s) => feature(s.geometria, { id: s.id }))),
    [existentes],
  );
  // Encuadre inicial (una sola vez): la forma en edición y las demás subparcelas.
  const [encuadre] = useState(() =>
    limites([
      ...(limite !== null ? [limite] : []),
      ...existentes.map((s) => s.geometria),
      ...(vertices.length >= 3 ? [aFeature(vertices).geometry] : []),
    ]),
  );
  const mapa = useRef<MapRef>(null);
  const camara = useRef<CameraRef>(null);
  // `getBounds` lanza (de forma síncrona) si el mapa nativo aún no terminó de cargar.
  const [cargado, setCargado] = useState(false);
  // Cámara y tamaño de la vista, para ubicar los tiradores (el mapa no gira ni se inclina).
  const [camaraVista, setCamaraVista] = useState<Pick<ViewState, 'center' | 'zoom'> | null>(null);
  const [tamano, setTamano] = useState<{ ancho: number; alto: number } | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const vista: Vista | null =
    camaraVista !== null && tamano !== null ? { centro: camaraVista.center, zoom: camaraVista.zoom, ...tamano } : null;
  const alCambiarCamara = (e: { nativeEvent: ViewState }): void => {
    const { center, zoom } = e.nativeEvent;
    setCamaraVista({ center, zoom });
  };

  // Si la forma se sale de la vista (al moverla, agrandarla o pegarla), la cámara la sigue.
  useEffect(() => {
    if (!cargado || arrastrando || vertices.length < 3) return;
    let vigente = true;
    const seguir = async (): Promise<void> => {
      const [oeste, sur, este, norte] = (await mapa.current?.getBounds()) ?? [];
      if (!vigente || oeste === undefined || sur === undefined || este === undefined || norte === undefined) return;
      const fuera = vertices.some(([lng, lat]) => lng < oeste || lng > este || lat < sur || lat > norte);
      const forma = limites([aFeature(vertices).geometry]);
      if (fuera && forma !== null) camara.current?.fitBounds(forma, { padding: MARGEN, duration: 300 });
    };
    seguir().catch(() => undefined); // Mapa desmontado a mitad de camino (cámara): no importa.
    return () => {
      vigente = false;
    };
  }, [cargado, arrastrando, vertices]);

  return (
    <View
      className="flex-1"
      onLayout={(e: LayoutChangeEvent) => setTamano({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height })}
    >
      <Map
        ref={mapa}
        style={ESTILO_CONTENEDOR}
        mapStyle={ESTILO_MAPA}
        logo={false}
        attribution={false}
        touchPitch={false}
        touchRotate={false}
        dragPan={!arrastrando}
        onRegionIsChanging={alCambiarCamara}
        onRegionDidChange={alCambiarCamara}
        onDidFinishLoadingMap={() => {
          setCargado(true);
          mapa.current
            ?.getViewState()
            .then(({ center, zoom }) => setCamaraVista({ center, zoom }))
            .catch(() => undefined); // Mapa desmontado: los tiradores esperan al próximo movimiento.
        }}
        onPress={(e) => {
          const [lng, lat] = e.nativeEvent.lngLat;
          onTocar([lng, lat]);
        }}
      >
        <Camera ref={camara} initialViewState={encuadre !== null ? { bounds: encuadre, padding: MARGEN } : undefined} />

        <GeoJSONSource id="limite-predio" data={contornoLimite}>
          <Layer id="limite-relleno" type="fill" paint={{ 'fill-color': COLOR_LIMITE, 'fill-opacity': 0.06 }} />
          <Layer
            id="limite-borde"
            type="line"
            paint={{ 'line-color': COLOR_LIMITE, 'line-width': 2, 'line-dasharray': [2, 1.5] }}
          />
        </GeoJSONSource>

        <GeoJSONSource id="referencia" data={referencia}>
          <Layer id="referencia-relleno" type="fill" paint={{ 'fill-color': COLOR_REFERENCIA, 'fill-opacity': 0.25 }} />
          <Layer id="referencia-borde" type="line" paint={{ 'line-color': COLOR_REFERENCIA, 'line-width': 1 }} />
        </GeoJSONSource>

        <GeoJSONSource id="edicion-contorno" data={edicion.contorno}>
          <Layer id="edicion-linea" type="line" paint={{ 'line-color': COLOR_EDICION, 'line-width': 3 }} />
        </GeoJSONSource>
        <GeoJSONSource id="edicion-vertices" data={edicion.vertices}>
          <Layer
            id="edicion-puntos"
            type="circle"
            paint={{
              'circle-radius': 5,
              'circle-color': '#FFFFFF',
              'circle-stroke-color': COLOR_EDICION,
              'circle-stroke-width': 2,
            }}
          />
        </GeoJSONSource>

        {mostrarUsuario && <UserLocation accuracy />}
      </Map>
      {forma !== undefined && vista !== null && (
        <TiradoresRectangulo vista={vista} forma={forma} onGesto={setArrastrando} />
      )}
      {mostrarUsuario && <BotonUbicacion camara={camara} />}
    </View>
  );
}
