/**
 * Medidas del rectángulo y «Ajuste preciso». La forma se ajusta sobre todo con los tiradores del
 * mapa (`TiradoresRectangulo`); aquí queda siempre visible el resumen (largo × ancho · giro) y,
 * plegados, los controles al metro: paso (1, 10 o 50 m), largo, ancho, giro y flechas para
 * moverlo en direcciones de pantalla (▲ norte, ▶ este), útiles con guantes o a pleno sol.
 */
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { BotonPaso, ControlMedida } from '@/components/mapa/ControlMedida';
import { paleta } from '@/lib/paleta';
import { giroVisible, type Rectangulo } from '@/services/geo/rectangulo';

const PASOS = [1, 10, 50] as const;
const FILA = 'flex-row flex-wrap items-center gap-2';
const ETIQUETA = 'min-w-14 text-base font-semibold text-foreground';

interface ControlesRectanguloProps {
  rect: Rectangulo;
  pegado: boolean;
  onLargo: (m: number) => void;
  onAncho: (m: number) => void;
  onGirar: (grados: number) => void;
  onMover: (norte: number, este: number) => void;
}

export function ControlesRectangulo({ rect, pegado, onLargo, onAncho, onGirar, onMover }: ControlesRectanguloProps) {
  const [paso, setPaso] = useState<number>(10);
  const [abierto, setAbierto] = useState(false);
  const Chevron = abierto ? ChevronUp : ChevronDown;
  return (
    <View className="gap-2.5">
      <Text className="text-sm font-medium text-meta">
        {pegado
          ? 'Pegada a una subparcela: estirarla la mantiene pegada; girarla, moverla o tocar el mapa la suelta.'
          : 'En el mapa, arrastra los puntos de los bordes para estirarla, el círculo de giro para rotarla y el centro para moverla. Tocar el mapa la centra ahí.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
        accessibilityLabel={`Ajuste preciso. ${Math.round(rect.largo)} por ${Math.round(rect.ancho)} metros, giro ${giroVisible(rect.giro)} grados`}
        onPress={() => setAbierto((a) => !a)}
        className="min-h-12 flex-row items-center gap-3 rounded-xl border border-border bg-card px-3 active:opacity-60"
      >
        <View className="flex-1">
          <Text className="text-base font-semibold tabular-nums text-foreground">
            {`${rect.largo.toLocaleString('es-CL')} × ${rect.ancho.toLocaleString('es-CL')} m · ${giroVisible(rect.giro).toLocaleString('es-CL')}°`}
          </Text>
          <Text className="text-sm text-meta">Ajuste preciso</Text>
        </View>
        <Chevron size={22} color={paleta.mutedForeground} />
      </Pressable>
      {abierto && <Preciso rect={rect} paso={paso} setPaso={setPaso} onLargo={onLargo} onAncho={onAncho} onGirar={onGirar} onMover={onMover} />}
    </View>
  );
}

interface PrecisoProps extends Omit<ControlesRectanguloProps, 'pegado'> {
  paso: number;
  setPaso: (p: number) => void;
}

function Preciso({ rect, paso, setPaso, onLargo, onAncho, onGirar, onMover }: PrecisoProps) {
  return (
    <View className="gap-2.5">
      <View className={FILA}>
        <Text className={ETIQUETA}>Paso</Text>
        {PASOS.map((p) => (
          <BotonPaso key={p} texto={`${p} m`} etiqueta={`Paso de ${p} metros`} activo={paso === p} onPress={() => setPaso(p)} />
        ))}
      </View>

      <ControlMedida etiqueta="Largo" valor={rect.largo} unidad="m" paso={paso} onCambiar={onLargo} />
      <ControlMedida etiqueta="Ancho" valor={rect.ancho} unidad="m" paso={paso} onCambiar={onAncho} />

      <View className={FILA}>
        <Text className={ETIQUETA}>Giro</Text>
        <BotonPaso texto="−15°" etiqueta="Girar 15 grados a la izquierda" onPress={() => onGirar(-15)} />
        <BotonPaso texto="−1°" etiqueta="Girar 1 grado a la izquierda" onPress={() => onGirar(-1)} />
        <Text
          className="min-w-[52px] text-center text-lg text-foreground"
          accessibilityLabel={`Giro ${giroVisible(rect.giro)} grados`}
        >
          {giroVisible(rect.giro).toLocaleString('es-CL')}°
        </Text>
        <BotonPaso texto="+1°" etiqueta="Girar 1 grado a la derecha" onPress={() => onGirar(1)} />
        <BotonPaso texto="+15°" etiqueta="Girar 15 grados a la derecha" onPress={() => onGirar(15)} />
      </View>

      <View className={FILA}>
        <Text className={ETIQUETA}>Mover</Text>
        <BotonPaso texto="▲" etiqueta={`Mover ${paso} m al norte`} onPress={() => onMover(paso, 0)} />
        <BotonPaso texto="▼" etiqueta={`Mover ${paso} m al sur`} onPress={() => onMover(-paso, 0)} />
        <BotonPaso texto="◀" etiqueta={`Mover ${paso} m al oeste`} onPress={() => onMover(0, -paso)} />
        <BotonPaso texto="▶" etiqueta={`Mover ${paso} m al este`} onPress={() => onMover(0, paso)} />
      </View>
      <Text className="text-sm text-meta">Las flechas la mueven de a un paso (arriba es el norte).</Text>
    </View>
  );
}
