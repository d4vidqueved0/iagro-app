import { Camera, ScanSearch } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { AvisoOrientativo } from '@/components/AvisoOrientativo';
import { PrediccionCard, type VistaPrediccion } from '@/components/PrediccionCard';
import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { MensajeError } from '@/components/ui/mensaje-error';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { mensajeVisible } from '@/lib/mensajes';
import { disponibilidad, type EstadoClasificacion } from '@/services/clasificacion';
import type { FotografiaLocal, PrediccionIaLocal } from '@/types/local';

interface Props {
  fotos: readonly FotografiaLocal[];
  predicciones: ReadonlyMap<string, PrediccionIaLocal>;
  estados: Readonly<Record<string, EstadoClasificacion>>;
  isOnline: boolean;
  onClasificar: (fotoId: string) => void;
  /**
   * `true` (por defecto): la sección muestra UN aviso orientativo antes de todos los resultados.
   * `false` solo si la pantalla ya lo muestra encima de la sección.
   */
  aviso?: boolean;
  /** `completa` para el agrónomo (5 clases); `resumida` para el agricultor (3 grupos). */
  vista?: VistaPrediccion;
}

const MOTIVO = {
  sin_sincronizar: 'Disponible cuando la foto se sincronice con el servidor.',
  sin_conexion: 'Requiere conexión a internet.',
} as const;

/** Consejo cuando el backend rechaza la foto por no mostrar una hoja clara o por falta de luz. */
export const CONSEJO_FOTO = 'Toma otra foto enfocando una sola hoja, de cerca y con buena luz.';

/** Segundos tras los que se avisa que el servidor gratuito puede estar despertando. */
const AVISO_ARRANQUE_S = 10;

/**
 * Mientras se espera la clasificación (hasta 90 s si el servidor estaba dormido): el aviso
 * orientativo ya visible (el de la sección), un esqueleto con la forma del resultado y un
 * mensaje por etapas.
 */
function Analizando() {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const lento = segundos >= AVISO_ARRANQUE_S;
  return (
    <Card className="gap-3" testID="prediccion-cargando">
      <View accessibilityLiveRegion="polite" className="gap-1">
        <Text variant="tarjeta">{lento ? 'El servidor se está activando…' : 'Analizando la imagen…'}</Text>
        <Text variant="meta">
          {lento
            ? 'Tras un rato sin uso puede tardar hasta un minuto y medio. Puedes seguir usando la app.'
            : 'Esto suele tomar unos segundos.'}
        </Text>
      </View>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} className="gap-1.5">
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="h-2 w-full rounded" />
        </View>
      ))}
    </Card>
  );
}

/**
 * Clasificación visual orientativa por foto: resultado guardado o botón para solicitarla.
 * UX Etapa C: la espera reserva el espacio del resultado (sin saltos) y explica la demora.
 * Un solo aviso orientativo para toda la sección (no uno por foto), siempre antes de los
 * resultados.
 */
export function ClasificacionSection({
  fotos,
  predicciones,
  estados,
  isOnline,
  onClasificar,
  aviso = true,
  vista = 'resumida',
}: Props) {
  if (fotos.length === 0) return null;
  return (
    <View className="gap-3">
      <EncabezadoSeccion titulo="Clasificación visual orientativa" />
      {aviso && <AvisoOrientativo />}
      {fotos.map((foto, i) => {
        const prediccion = predicciones.get(foto.id);
        const estado = estados[foto.id];
        const disp = disponibilidad(foto, isOnline);
        return (
          <View key={foto.id} className="gap-2">
            {fotos.length > 1 && <Text variant="meta">Foto {i + 1}</Text>}
            {prediccion !== undefined ? (
              <PrediccionCard prediccion={prediccion} aviso={false} vista={vista} />
            ) : estado?.fase === 'enviando' ? (
              <Analizando />
            ) : estado?.fase === 'en_cola' ? (
              <Card testID="prediccion-en-cola">
                <Text variant="tarjeta">En espera…</Text>
                <Text variant="meta">Se analiza cuando termine la foto anterior.</Text>
              </Card>
            ) : estado?.fase === 'guardada' ? (
              <View className="gap-2" testID="prediccion-sin-mostrar">
                <MensajeError>El resultado se guardó, pero no pudimos mostrarlo.</MensajeError>
                <Button variant="outline" icono={ScanSearch} onPress={() => onClasificar(foto.id)}>
                  Reintentar
                </Button>
              </View>
            ) : (
              <>
                <Button
                  variant="outline"
                  icono={ScanSearch}
                  disabled={disp !== 'lista'}
                  onPress={() => onClasificar(foto.id)}
                >
                  Solicitar clasificación orientativa
                </Button>
                {disp !== 'lista' && <Text variant="meta">{MOTIVO[disp]}</Text>}
              </>
            )}
            {estado?.fase === 'error' && estado.fotoNoApta === true && (
              <AvisoEnLinea
                testID="foto-no-apta"
                accessibilityRole="alert"
                icono={Camera}
                titulo="No pudimos reconocer una hoja con claridad"
              >
                {`${estado.mensaje} ${CONSEJO_FOTO}`}
              </AvisoEnLinea>
            )}
            {estado?.fase === 'error' && estado.fotoNoApta !== true && (
              <MensajeError>
                {mensajeVisible(estado.mensaje, 'clasificar') +
                  (estado.tipo === 'reintentable' ? ' Puedes intentarlo de nuevo.' : '')}
              </MensajeError>
            )}
          </View>
        );
      })}
    </View>
  );
}
