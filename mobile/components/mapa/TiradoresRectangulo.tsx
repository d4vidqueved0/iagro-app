/**
 * Tiradores sobre el mapa para ajustar el rectángulo en edición con el dedo: los puntos de los
 * 4 lados lo estiran (el lado opuesto queda fijo), el círculo de giro lo rota alrededor del centro
 * (con imán cada 15°) y el del centro lo mueve. Lo que no es tirador deja pasar el toque al mapa.
 *
 * Todo se calcula en JS con la vista de la cámara (`services/geo/pantalla.ts`), sin llamadas
 * asíncronas al mapa durante el arrastre (sistema de respuesta táctil de React Native, sin
 * dependencias nuevas). Cada gesto parte de la forma que había al empezar más
 * el desplazamiento acumulado (sin deriva) y se aplica a lo sumo una vez por cuadro.
 */
import { Move, RotateCw } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type GestureResponderEvent } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { COLOR_EDICION } from '@/services/geo/estiloMapa';
import { aGeoDesdePantalla, aPantalla, imanGiro, metrosPorPixel, rumboPantalla, type Punto, type Vista } from '@/services/geo/pantalla';
import { ejesRectangulo, giroVisible, puntoMedioLado, type LadoRectangulo, type Rectangulo } from '@/services/geo/rectangulo';
import type { PosicionGeo } from '@/types/forms';

/** Zona táctil de cada tirador (CLAUDE.md §5.9: 48 px). */
const TACTIL = 48;
/** Distancia (px) del tirador de giro más allá del lado delantero. */
const SEPARACION_GIRO = 40;
/** Bajo este largo en pantalla (px) no se muestran los tiradores de ese lado: taparían el centro. */
const MIN_LADO_PX = 64;
const LADOS: readonly LadoRectangulo[] = ['adelante', 'atras', 'derecha', 'izquierda'];
const NOMBRE_LADO: Record<LadoRectangulo, string> = {
  adelante: 'Estirar el extremo delantero',
  atras: 'Estirar el extremo trasero',
  derecha: 'Estirar el costado derecho',
  izquierda: 'Estirar el costado izquierdo',
};

export interface AccionesForma {
  rect: Rectangulo;
  onEstirar: (base: Rectangulo, lado: LadoRectangulo, metros: number) => void;
  onGiro: (grados: number) => void;
  onCentro: (p: PosicionGeo) => void;
}

type Tirador = LadoRectangulo | 'giro' | 'centro';

interface TiradoresProps {
  vista: Vista;
  forma: AccionesForma;
  /** Avisa al mapa que hay un arrastre en curso (suspende el paneo y el seguimiento de cámara). */
  onGesto: (activo: boolean) => void;
}

/** Vector de pantalla (x a la derecha, y hacia abajo) de un eje (este, norte). */
const enPantalla = ([e, n]: readonly [number, number]): Punto => [e, -n];

export function TiradoresRectangulo({ vista, forma, onGesto }: TiradoresProps) {
  const { rect } = forma;
  const [activo, setActivo] = useState<Tirador | null>(null);
  // Forma, cámara y dedo al empezar el arrastre: cada movimiento parte de ahí (sin deriva).
  const inicio = useRef<{ tirador: Tirador; base: Rectangulo; vistaBase: Vista; x0: number; y0: number } | null>(null);
  const cuadro = useRef<number | null>(null);
  const pendiente = useRef<(() => void) | null>(null);

  useEffect(() => () => {
    if (cuadro.current !== null) cancelAnimationFrame(cuadro.current);
  }, []);

  const centro = aPantalla(vista, rect.centro);
  const mpp = metrosPorPixel(rect.centro[1], vista.zoom);
  const { u } = ejesRectangulo(rect.giro);
  const uPx = enPantalla(u);
  const distGiro = rect.largo / 2 / mpp + SEPARACION_GIRO;
  const giroPx: Punto = [centro[0] + uPx[0] * distGiro, centro[1] + uPx[1] * distGiro];

  /** Aplica a lo sumo un cambio por cuadro (equipos de 4 GB). */
  const aplicar = (f: () => void): void => {
    pendiente.current = f;
    if (cuadro.current !== null) return;
    cuadro.current = requestAnimationFrame(() => {
      cuadro.current = null;
      pendiente.current?.();
      pendiente.current = null;
    });
  };

  const mover = (dx: number, dy: number): void => {
    if (inicio.current === null) return;
    const { tirador, base, vistaBase } = inicio.current;
    const c = aPantalla(vistaBase, base.centro);
    const m = metrosPorPixel(base.centro[1], vistaBase.zoom);
    if (tirador === 'centro') {
      aplicar(() => forma.onCentro(aGeoDesdePantalla(vistaBase, [c[0] + dx, c[1] + dy])));
    } else if (tirador === 'giro') {
      const eje = enPantalla(ejesRectangulo(base.giro).u);
      const d = base.largo / 2 / m + SEPARACION_GIRO;
      const dedo: Punto = [c[0] + eje[0] * d + dx, c[1] + eje[1] * d + dy];
      aplicar(() => forma.onGiro(imanGiro(rumboPantalla(c, dedo))));
    } else {
      const { u: ue, v: ve } = ejesRectangulo(base.giro);
      const eje = tirador === 'adelante' || tirador === 'atras' ? ue : ve;
      const signo = tirador === 'adelante' || tirador === 'derecha' ? 1 : -1;
      // Desplazamiento del dedo en metros (este, norte) proyectado sobre la normal del lado.
      const metros = signo * m * (dx * eje[0] - dy * eje[1]);
      aplicar(() => forma.onEstirar(base, tirador, metros));
    }
  };

  const terminar = (): void => {
    if (cuadro.current !== null) cancelAnimationFrame(cuadro.current);
    cuadro.current = null;
    pendiente.current?.();
    pendiente.current = null;
    inicio.current = null;
    setActivo(null);
    onGesto(false);
  };

  const iniciar = (tirador: Tirador, x0: number, y0: number): void => {
    inicio.current = { tirador, base: rect, vistaBase: vista, x0, y0 };
    setActivo(tirador);
    onGesto(true);
  };

  const moverDedo = (x: number, y: number): void => {
    const i = inicio.current;
    if (i !== null) mover(x - i.x0, y - i.y0);
  };

  const zona = { onIniciar: iniciar, onMover: moverDedo, onTerminar: terminar };

  const largoPx = rect.largo / mpp;
  const anchoPx = rect.ancho / mpp;
  const etiqueta =
    activo === 'giro'
      ? `${giroVisible(rect.giro).toLocaleString('es-CL')}°`
      : activo !== null
        ? `${Math.round(rect.largo).toLocaleString('es-CL')} × ${Math.round(rect.ancho).toLocaleString('es-CL')} m`
        : null;

  return (
    <View pointerEvents="box-none" className="absolute inset-0">
      {/* Línea del centro al tirador de giro (rotada en línea: valor calculado). */}
      <View
        pointerEvents="none"
        className="absolute h-0.5 bg-white"
        style={{
          left: (centro[0] + giroPx[0]) / 2 - distGiro / 2,
          top: (centro[1] + giroPx[1]) / 2 - 1,
          width: distGiro,
          transform: [{ rotate: `${rect.giro - 90}deg` }],
        }}
      />
      {LADOS.map((lado) => {
        const largoLado = lado === 'adelante' || lado === 'atras' ? anchoPx : largoPx;
        if (largoLado < MIN_LADO_PX) return null;
        const p = aPantalla(vista, puntoMedioLado(rect, lado));
        return (
          <Zona key={lado} punto={p} etiqueta={NOMBRE_LADO[lado]} tirador={lado} {...zona}>
            <View className="h-6 w-6 rounded-full border-[3px] border-[#B3261E] bg-white" />
          </Zona>
        );
      })}
      <Zona punto={centro} etiqueta="Mover la forma" tirador="centro" {...zona}>
        <View className="h-10 w-10 items-center justify-center rounded-full border-2 border-[#B3261E] bg-white">
          <Move size={20} color={COLOR_EDICION} />
        </View>
      </Zona>
      <Zona punto={giroPx} etiqueta="Girar la forma" tirador="giro" {...zona}>
        <View className="h-10 w-10 items-center justify-center rounded-full border-2 border-[#B3261E] bg-white">
          <RotateCw size={20} color={COLOR_EDICION} />
        </View>
      </Zona>
      {etiqueta !== null && (
        <View pointerEvents="none" className="absolute left-0 right-0 top-2 items-center">
          <Text className="rounded-lg bg-white/90 px-3 py-1 text-base font-semibold tabular-nums text-foreground">
            {etiqueta}
          </Text>
        </View>
      )}
    </View>
  );
}

interface ZonaProps {
  punto: Punto;
  etiqueta: string;
  tirador: Tirador;
  onIniciar: (tirador: Tirador, x: number, y: number) => void;
  onMover: (x: number, y: number) => void;
  onTerminar: () => void;
  children: ReactNode;
}

/** Zona táctil de un tirador con el sistema de respuesta de React Native (sin dependencias nuevas). */
function Zona({ punto, etiqueta, tirador, onIniciar, onMover, onTerminar, children }: ZonaProps) {
  return (
    <View
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e: GestureResponderEvent) => onIniciar(tirador, e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onResponderMove={(e: GestureResponderEvent) => onMover(e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onResponderRelease={onTerminar}
      onResponderTerminate={onTerminar}
      accessibilityLabel={etiqueta}
      className="absolute h-12 w-12 items-center justify-center"
      style={{ left: punto[0] - TACTIL / 2, top: punto[1] - TACTIL / 2 }}
    >
      {children}
    </View>
  );
}
