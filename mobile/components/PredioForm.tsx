import type { ReactNode } from 'react';
import { useState } from 'react';

import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { UbicacionField } from '@/components/UbicacionField';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable } from '@/lib/mensajes';
import { formatearHectareas } from '@/services/geo/poligono';
import { parseDecimal, validarPredio } from '@/services/validation';
import type { Coordenadas, PredioInput } from '@/types/forms';

interface PredioFormProps {
  inicial?: { nombre: string; superficie_ha: number | null };
  textoGuardar: string;
  /** Confirmación breve tras guardar (toast); sin ella no se muestra (p. ej. paso 1 del alta). */
  mensajeExito?: string;
  /** `partida`: punto donde empieza la forma del límite (solo en el alta). */
  onGuardar: (input: PredioInput, partida: Coordenadas | null) => Promise<void>;
  /** Contenido fijo sobre el formulario (p. ej. `OfflineBanner`). */
  cabecera?: ReactNode;
  /** Alta: pide el punto de partida del límite (GPS, opcional). */
  pedirPartida?: boolean;
  /** Edición: superficie real del predio (área del límite). */
  superficieLimiteHa?: number | null;
}

/**
 * Datos del predio, compartido por «Nuevo predio» (paso 1 de 2) y «Editar predio». Funciona sin
 * conexión. El límite (obligatorio) se dibuja aparte con `LimiteEditor`; las hectáreas son
 * opcionales y solo dan el tamaño de la forma inicial del límite.
 * UX Etapa B: el teclado no tapa los campos (`PantallaFormulario`), la acción queda fija al pie,
 * muestra «Guardando…» y los errores se explican en español.
 */
export function PredioForm({
  inicial,
  textoGuardar,
  mensajeExito,
  onGuardar,
  cabecera,
  pedirPartida = false,
  superficieLimiteHa = null,
}: PredioFormProps) {
  const toast = useToast();
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [superficie, setSuperficie] = useState(
    inicial?.superficie_ha != null ? String(inicial.superficie_ha).replace('.', ',') : '',
  );
  const [partida, setPartida] = useState<Coordenadas | null>(null);
  const [errores, setErrores] = useState<Partial<Record<string, string>>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const superficieHa = parseDecimal(superficie);

  const guardar = async (): Promise<void> => {
    if (guardando) return;
    const r = validarPredio({ nombre, superficie, ubicacion: partida });
    if (!r.ok) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setErrorGeneral(null);
    setGuardando(true);
    try {
      await onGuardar(r.value, partida);
      if (mensajeExito !== undefined) toast.exito(mensajeExito);
    } catch (error) {
      console.warn('No se pudo guardar el predio', error);
      setErrorGeneral(mensajeAmigable(error, 'guardar'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <PantallaFormulario
      cabecera={cabecera}
      pie={
        <>
          <Text variant="meta" className="text-center">
            {pedirPartida ? 'Paso 1 de 2 · luego dibujas el límite del predio.' : 'Se guarda en el teléfono y se envía cuando haya conexión.'}
          </Text>
          <Button loading={guardando} loadingText="Guardando…" onPress={() => void guardar()}>
            {textoGuardar}
          </Button>
        </>
      }
    >
      <FormField
        label="Nombre del predio"
        value={nombre}
        onChangeText={setNombre}
        maxLength={200}
        autoCapitalize="words"
        placeholder="Ej.: Fundo Los Robles"
        error={errores.nombre}
      />
      {superficieLimiteHa !== null && (
        <Text variant="cuerpo" testID="superficie-limite">
          {`Superficie del predio: ${formatearHectareas(superficieLimiteHa)} (área del límite)`}
        </Text>
      )}
      <FormField
        label={pedirPartida ? 'Superficie (ha, opcional)' : 'Superficie declarada (ha, opcional)'}
        value={superficie}
        onChangeText={setSuperficie}
        keyboardType="decimal-pad"
        placeholder="Ej.: 12,5"
        error={errores.superficie}
      />
      {pedirPartida && (
        <>
          <Text variant="meta">
            {typeof superficieHa === 'number' && superficieHa > 0
              ? `El límite empezará como un cuadrado de ${formatearHectareas(superficieHa)}; luego lo ajustas.`
              : 'Sin superficie, el límite empieza como un cuadrado de 1 ha; luego lo ajustas.'}
          </Text>
          <UbicacionField label="Punto de partida del límite (opcional)" value={partida} onChange={setPartida} autoCapturar />
          <MensajeError variante="campo">{errores.ubicacion}</MensajeError>
        </>
      )}
      <MensajeError>{errorGeneral}</MensajeError>
    </PantallaFormulario>
  );
}
