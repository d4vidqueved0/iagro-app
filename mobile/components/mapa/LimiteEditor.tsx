/**
 * Editor del LÍMITE del predio: el mismo rectángulo que las subparcelas (se centra tocando el
 * mapa, se dimensiona y gira en metros), sin variedad ni fecha. El límite es neutro (no muestra el
 * estado del cultivo) y obligatorio; las subparcelas existentes deben seguir dentro.
 *
 * Se usa en el paso 2 de «Nuevo predio» y en «Ajustar límite». Superficie y validación en tiempo
 * real (Turf, offline).
 */
import type { Polygon } from 'geojson';
import { Ruler } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { AvisoForma } from '@/components/mapa/AvisoForma';
import { ControlesRectangulo } from '@/components/mapa/ControlesRectangulo';
import { EditorPoligono } from '@/components/mapa/EditorPoligono';
import { MapaSeguro } from '@/components/mapa/MapaSeguro';
import { Button } from '@/components/ui/button';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { usePermission } from '@/hooks/usePermission';
import { useRectangulo } from '@/hooks/useRectangulo';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { subparcelaFueraDelLimite } from '@/services/geo/limitePredio';
import { formatearHectareas, validarPoligono, verticesDe } from '@/services/geo/poligono';
import { rectanguloEnvolvente, rectanguloExacto, verticesRectangulo, type Rectangulo } from '@/services/geo/rectangulo';
import type { SubparcelaGeo } from '@/services/geo/solape';
import type { PosicionGeo } from '@/types/forms';

/** Diferencia con la superficie indicada desde la que se muestra el aviso (5 %). */
const DIFERENCIA_AVISO = 0.05;

interface LimiteEditorProps {
  /** Rectángulo inicial (alta) o el límite guardado (edición). */
  inicial: { rect: Rectangulo } | { geometria: Polygon };
  /** Subparcelas del predio: se dibujan como referencia y deben quedar dentro. */
  subparcelas: readonly SubparcelaGeo[];
  /** Superficie declarada, para avisar si la forma se aleja de ella. */
  superficieDeclaradaHa: number | null;
  titulo: string;
  mensajeExito: string;
  onGuardar: (vertices: PosicionGeo[]) => Promise<void>;
  /** Al inicio del contenido desplazable (p. ej. instrucciones del paso). */
  encabezado?: ReactNode;
  /** Bajo el botón principal (p. ej. «Volver a los datos»). */
  secundario?: ReactNode;
  cabecera?: ReactNode;
}

function rectanguloDe(inicial: LimiteEditorProps['inicial']): { rect: Rectangulo; irregular: boolean } {
  if ('rect' in inicial) return { rect: inicial.rect, irregular: false };
  const exacto = rectanguloExacto(inicial.geometria);
  return exacto !== null ? { rect: exacto, irregular: false } : { rect: rectanguloEnvolvente(inicial.geometria), irregular: true };
}

export function LimiteEditor({
  inicial,
  subparcelas,
  superficieDeclaradaHa,
  titulo,
  mensajeExito,
  onGuardar,
  encabezado,
  secundario,
  cabecera,
}: LimiteEditorProps) {
  const ubicacion = usePermission('ubicacion');
  const toast = useToast();
  const [{ rect: rectInicial, irregular }] = useState(() => rectanguloDe(inicial));
  const forma = useRectangulo(rectInicial);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Hasta que se toque la forma, se conserva el límite guardado tal cual.
  const vertices = useMemo(
    () => (!forma.modificado && 'geometria' in inicial ? verticesDe(inicial.geometria) : verticesRectangulo(forma.rect)),
    [forma.modificado, forma.rect, inicial],
  );
  const validacion = useMemo(() => validarPoligono(vertices), [vertices]);
  const fuera = useMemo(
    () => (validacion.ok ? subparcelaFueraDelLimite(validacion.poligono.geometry, subparcelas) : null),
    [validacion, subparcelas],
  );
  const listo = validacion.ok && fuera === null;
  const diferencia =
    validacion.ok && superficieDeclaradaHa !== null && superficieDeclaradaHa > 0
      ? (validacion.area.ha - superficieDeclaradaHa) / superficieDeclaradaHa
      : 0;

  const motivo = !validacion.ok
    ? 'Corrige la forma para poder guardar.'
    : fuera !== null
      ? `La subparcela «${fuera.nombre}» quedaría fuera del límite.`
      : null;

  const guardar = async (): Promise<void> => {
    if (guardando || !listo) return;
    setErrorGeneral(null);
    setGuardando(true);
    try {
      await onGuardar(vertices);
      toast.exito(mensajeExito);
    } catch (error) {
      console.warn('No se pudo guardar el límite del predio', error);
      setErrorGeneral(mensajeAmigable(error, 'guardar'));
      setGuardando(false);
    }
  };

  return (
    <PantallaFormulario
      cabecera={
        <>
          {cabecera}
          <MapaSeguro className="mx-3 mt-3 h-[360px] rounded-2xl">
            <EditorPoligono
              vertices={vertices}
              existentes={subparcelas}
              onTocar={forma.centrarEn}
              mostrarUsuario={ubicacion.estado === 'concedido'}
              forma={{ rect: forma.rect, onEstirar: forma.estirarLado, onGiro: forma.fijarGiro, onCentro: forma.centrarEn }}
            />
          </MapaSeguro>
        </>
      }
      pie={
        <>
          {motivo !== null && (
            <Text variant="meta" className="text-center text-destructive">
              {motivo}
            </Text>
          )}
          <Button loading={guardando} loadingText="Guardando…" disabled={!listo} onPress={() => void guardar()}>
            {titulo}
          </Button>
          {secundario}
        </>
      }
    >
      {encabezado}
      <View accessibilityLiveRegion="polite" className="gap-2">
        {validacion.ok ? (
          <View className="flex-row items-center gap-3 rounded-xl border border-border bg-card p-3">
            <Ruler size={20} color={paleta.primary} />
            <View className="flex-1">
              <Text variant="tarjeta">{formatearHectareas(validacion.area.ha)}</Text>
              <Text variant="meta">Superficie del predio · se actualiza al ajustar el límite</Text>
            </View>
          </View>
        ) : (
          <AvisoForma tono="error">{validacion.mensaje}</AvisoForma>
        )}
        {Math.abs(diferencia) > DIFERENCIA_AVISO && superficieDeclaradaHa !== null && (
          <AvisoForma tono="aviso">
            {`Indicaste ${formatearHectareas(superficieDeclaradaHa)}; el límite mide ${
              validacion.ok ? formatearHectareas(validacion.area.ha) : '—'
            }. Al guardar, manda el límite.`}
          </AvisoForma>
        )}
        {fuera !== null && (
          <AvisoForma tono="error">
            {`La subparcela «${fuera.nombre}» quedaría fuera (${fuera.m2} m²). Amplía o mueve el límite.`}
          </AvisoForma>
        )}
        {irregular && !forma.modificado && (
          <AvisoForma tono="aviso">Este límite no es un rectángulo. Si ajustas la forma, se reemplaza por uno.</AvisoForma>
        )}
      </View>

      <View className="border-t border-border pt-4">
        <Text variant="seccion">Forma y posición del límite</Text>
        <Text variant="meta">Toca el mapa para centrarlo donde está tu campo.</Text>
      </View>
      <ControlesRectangulo
        rect={forma.rect}
        pegado={false}
        onLargo={forma.fijarLargo}
        onAncho={forma.fijarAncho}
        onGirar={forma.girar}
        onMover={forma.mover}
      />
      {errorGeneral !== null && <AvisoForma tono="error">{errorGeneral}</AvisoForma>}
    </PantallaFormulario>
  );
}
