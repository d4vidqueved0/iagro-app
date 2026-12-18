/**
 * Formulario de subparcela (alta y edición) con una forma predefinida: un rectángulo que se
 * ajusta con tiradores en el mapa (estirar, girar, mover) o al metro en «Ajuste preciso» y se puede pegar al lado de una
 * subparcela vecina. Superficie y validación en tiempo real (Turf, offline).
 *
 * UX Etapa B: el mapa queda fijo arriba; nombre y variedad van primero para que el teclado no
 * los tape; «Guardar» queda fijo al pie con el motivo visible cuando está deshabilitado.
 *
 * P2: la subparcela es la unidad de cultivo. La variedad de trigo es obligatoria y la fecha de
 * siembra, opcional (reemplazan a la antigua sección «Siembras» del predio).
 */
import type { Polygon } from 'geojson';
import { Ruler } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { FormField } from '@/components/FormField';
import { AvisoForma as Aviso } from '@/components/mapa/AvisoForma';
import { ControlesRectangulo } from '@/components/mapa/ControlesRectangulo';
import { EditorPoligono } from '@/components/mapa/EditorPoligono';
import { MapaSeguro } from '@/components/mapa/MapaSeguro';
import { PegarA } from '@/components/mapa/PegarA';
import { Button } from '@/components/ui/button';
import { DatePickerField } from '@/components/ui/date-picker-field';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { VariedadTrigoField } from '@/components/VariedadTrigoField';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable } from '@/lib/mensajes';
import { esVariedadValida } from '@/lib/variedadesTrigo';
import { paleta } from '@/lib/paleta';
import { useRectangulo } from '@/hooks/useRectangulo';
import { formatearHectareas, validarPoligono, verticesDe } from '@/services/geo/poligono';
import { rectanguloEnvolvente, rectanguloExacto, verticesRectangulo, type Rectangulo } from '@/services/geo/rectangulo';
import { m2FueraDelLimite, TOLERANCIA_LIMITE_M2 } from '@/services/geo/limitePredio';
import { buscarSolape, type SubparcelaGeo } from '@/services/geo/solape';
import type { PosicionGeo, SubparcelaInput } from '@/types/forms';

/** Forma inicial de una subparcela nueva: 100 m × 50 m (0,5 ha), largo de norte a sur. */
const NUEVA = { largo: 100, ancho: 50, giro: 0 } as const;

interface SubparcelaEditorProps {
  /** `geometria` null: subparcela nueva. */
  inicial: { nombre: string; variedad: string; fechaSiembra: string | null; geometria: Polygon | null };
  /** Otras subparcelas del predio (sin la que se edita), para referencia, solapes y pegado. */
  existentes: readonly SubparcelaGeo[];
  /** Límite del predio: la subparcela debe quedar dentro (null solo en predios antiguos). */
  limite: Polygon | null;
  centro: PosicionGeo;
  titulo: string;
  /** Confirmación breve tras guardar (toast). */
  mensajeExito: string;
  onGuardar: (input: SubparcelaInput) => Promise<void>;
  /** Al inicio del contenido desplazable (p. ej. estado de sincronización). */
  encabezado?: ReactNode;
  /** Al final del contenido desplazable (p. ej. «Eliminar subparcela»). */
  pie?: ReactNode;
  /** Fijo sobre el mapa (p. ej. `OfflineBanner`). */
  cabecera?: ReactNode;
}

function rectanguloInicial(geometria: Polygon | null, centro: PosicionGeo): { rect: Rectangulo; irregular: boolean } {
  if (geometria === null) return { rect: { centro, ...NUEVA }, irregular: false };
  const exacto = rectanguloExacto(geometria);
  return exacto !== null ? { rect: exacto, irregular: false } : { rect: rectanguloEnvolvente(geometria), irregular: true };
}

export function SubparcelaEditor({
  inicial,
  existentes,
  limite,
  centro,
  titulo,
  mensajeExito,
  onGuardar,
  encabezado,
  pie,
  cabecera,
}: SubparcelaEditorProps) {
  const ubicacion = usePermission('ubicacion');
  const toast = useToast();
  const [{ rect: rectInicial, irregular }] = useState(() => rectanguloInicial(inicial.geometria, centro));
  const forma = useRectangulo(rectInicial);
  const [nombre, setNombre] = useState(inicial.nombre);
  const [variedad, setVariedad] = useState(inicial.variedad);
  const [fechaSiembra, setFechaSiembra] = useState<string | null>(inicial.fechaSiembra);
  const [errorNombre, setErrorNombre] = useState<string | undefined>();
  const [errorVariedad, setErrorVariedad] = useState<string | undefined>();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Hasta que se toque la forma, se conserva la geometría guardada tal cual (p. ej. al
  // cambiar solo el nombre de una subparcela dibujada antes con vértices).
  const vertices = useMemo(
    () =>
      !forma.modificado && inicial.geometria !== null ? verticesDe(inicial.geometria) : verticesRectangulo(forma.rect),
    [forma.modificado, forma.rect, inicial.geometria],
  );
  const validacion = useMemo(() => validarPoligono(vertices), [vertices]);
  const solape = useMemo(
    () => (validacion.ok ? buscarSolape(validacion.poligono.geometry, existentes) : null),
    [validacion, existentes],
  );
  const fueraM2 = useMemo(
    () => (validacion.ok && limite !== null ? m2FueraDelLimite(validacion.poligono.geometry, limite) : 0),
    [validacion, limite],
  );
  const fuera = fueraM2 > TOLERANCIA_LIMITE_M2;
  const listo = validacion.ok && solape === null && !fuera;

  const motivo = !validacion.ok
    ? 'Corrige la forma para poder guardar.'
    : fuera
      ? 'La subparcela se sale del límite del predio: muévela o achícala.'
      : solape !== null
        ? `Se superpone con «${solape.nombre}»: muévela para poder guardar.`
        : null;

  const guardar = async (): Promise<void> => {
    if (guardando) return;
    const n = nombre.trim();
    if (n.length === 0 || n.length > 120) {
      setErrorNombre('Indica un nombre (máximo 120 caracteres).');
      return;
    }
    setErrorNombre(undefined);
    if (!esVariedadValida(variedad)) {
      setErrorVariedad('Elige la variedad de trigo sembrada.');
      return;
    }
    setErrorVariedad(undefined);
    if (!listo) return;
    setErrorGeneral(null);
    setGuardando(true);
    try {
      await onGuardar({ nombre: n, variedad_trigo: variedad.trim(), fecha_siembra: fechaSiembra, vertices });
      toast.exito(mensajeExito);
    } catch (error) {
      console.warn('No se pudo guardar la subparcela', error);
      setErrorGeneral(mensajeAmigable(error, 'guardar'));
      setGuardando(false);
    }
  };

  return (
    <PantallaFormulario
      cabecera={
        <>
          {cabecera}
          <MapaSeguro className="mx-3 mt-3 h-[340px] rounded-2xl">
            <EditorPoligono
              vertices={vertices}
              existentes={existentes}
              limite={limite}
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
              <Text variant="meta">{Math.round(validacion.area.m2).toLocaleString('es-CL')} m² · se actualiza al ajustar la forma</Text>
            </View>
          </View>
        ) : (
          <Aviso tono="error">{validacion.mensaje}</Aviso>
        )}
        {fuera && (
          <Aviso tono="error">
            {`Se sale del límite del predio (${Math.round(fueraM2)} m² fuera). Muévela o achícala; el límite se ajusta desde el mapa del predio.`}
          </Aviso>
        )}
        {solape !== null && (
          <Aviso tono="error">
            Se superpone con «{solape.nombre}» ({solape.m2} m²). Muévela o usa «Pegar a otra subparcela».
          </Aviso>
        )}
        {irregular && !forma.modificado && (
          <Aviso tono="aviso">Esta subparcela se dibujó con vértices. Si ajustas la forma, se reemplaza por el rectángulo.</Aviso>
        )}
      </View>

      <FormField label="Nombre" value={nombre} onChangeText={setNombre} maxLength={120} error={errorNombre} placeholder="Ej.: Lote norte" />
      <VariedadTrigoField label="Variedad de trigo" value={variedad} onChange={setVariedad} error={errorVariedad} />
      <DatePickerField
        label="Fecha de siembra"
        value={fechaSiembra}
        onChange={setFechaSiembra}
        opcional
        maximumDate={new Date()}
      />

      <View className="border-t border-border pt-4">
        <Text variant="seccion">Forma y posición</Text>
      </View>
      <ControlesRectangulo
        rect={forma.rect}
        pegado={forma.pegado !== null}
        onLargo={forma.fijarLargo}
        onAncho={forma.fijarAncho}
        onGirar={forma.girar}
        onMover={forma.mover}
      />
      <PegarA
        vecinas={existentes}
        pegadoA={forma.pegado === null ? null : { vecinaId: forma.pegado.vecina.id, indice: forma.pegado.indice }}
        onPegar={forma.pegar}
        onSoltar={forma.soltar}
      />
      {errorGeneral !== null && <Aviso tono="error">{errorGeneral}</Aviso>}
      {pie !== undefined && <View className="mt-2 gap-2 border-t border-border pt-5">{pie}</View>}
    </PantallaFormulario>
  );
}
