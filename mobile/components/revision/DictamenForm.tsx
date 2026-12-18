import { useState } from 'react';
import { Keyboard, View } from 'react-native';

import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { MensajeError } from '@/components/ui/mensaje-error';
import { RadioOption } from '@/components/ui/radio-option';
import { Text } from '@/components/ui/text';
import { mensajeVisible } from '@/lib/mensajes';
import { cn } from '@/lib/utils';
import { DESCRIPCION_DICTAMEN, ETIQUETA_REVISION, type EstadoDictamen } from '@/types/fase8';

const OPCIONES: readonly EstadoDictamen[] = ['aceptada', 'requiere_antecedentes', 'rechazada'];

export interface DictamenInicial {
  /** `null` si la observación está pendiente de revisión (no hay dictamen vigente que precargar). */
  estado: EstadoDictamen | null;
  comentario: string | null;
}

interface Props {
  inicial?: DictamenInicial | null;
  guardando: boolean;
  error: string | null;
  /** Devuelve `true` si se guardó: el formulario se cierra y queda «Cambiar dictamen». */
  onGuardar: (estado: EstadoDictamen, comentario: string | null) => Promise<boolean> | void;
  /**
   * QA final: si se entrega, con «Aceptada» el botón principal es «Aceptar y prescribir»: guarda
   * el dictamen y abre la prescripción (el dictamen va antes en la cola de envío).
   */
  onPrescribir?: () => void;
  /** Al enfocar el comentario (la pantalla lo lleva a la vista sobre el teclado). */
  onFocusComentario?: () => void;
}

interface Borrador {
  estado: EstadoDictamen | null;
  comentario: string;
}

const desdeInicial = (i: DictamenInicial | null): Borrador => ({ estado: i?.estado ?? null, comentario: i?.comentario ?? '' });
// El comentario se guarda recortado: tras guardar, el valor que vuelve debe contar como igual.
const iguales = (a: Borrador, b: Borrador): boolean => a.estado === b.estado && a.comentario.trim() === b.comentario.trim();

/**
 * Formulario del agrónomo asignado. Funciona offline: el dictamen se encola.
 * UX Etapa C: motivo visible cuando no se puede guardar, «Guardando dictamen…» y confirmación
 * antes de rechazar (es la única decisión que cierra la observación para el agricultor).
 *
 * El borrador sobrevive a la sincronización: si llega otro dictamen (o el agricultor editó y el
 * servidor reinició la revisión) mientras el agrónomo escribe, no se pisa lo escrito; se avisa.
 * Sin cambios propios, el formulario adopta el valor nuevo.
 */
export function DictamenForm({ inicial = null, guardando, error, onGuardar, onPrescribir, onFocusComentario }: Props) {
  const nuevaBase = desdeInicial(inicial);
  const [base, setBase] = useState<Borrador>(nuevaBase);
  const [borrador, setBorrador] = useState<Borrador>(nuevaBase);
  const [cambioExterno, setCambioExterno] = useState(false);
  // Con un dictamen vigente el formulario empieza cerrado: la tarjeta del dictamen ya lo muestra.
  const [abierto, setAbierto] = useState(nuevaBase.estado === null);
  // Ajuste de estado al cambiar la prop, durante el render (patrón de React, sin efecto).
  if (!iguales(base, nuevaBase)) {
    setBase(nuevaBase);
    // La revisión volvió a pendiente (el agricultor respondió): hay que dictaminar de nuevo.
    if (nuevaBase.estado === null) setAbierto(true);
    if (iguales(borrador, base) || iguales(borrador, nuevaBase)) {
      setBorrador(nuevaBase);
      setCambioExterno(false);
    } else {
      setCambioExterno(true);
    }
  }
  const { estado, comentario } = borrador;
  const setEstado = (e: EstadoDictamen): void => setBorrador((b) => ({ ...b, estado: e }));
  const setComentario = (c: string): void => setBorrador((b) => ({ ...b, comentario: c }));
  const confirmar = useConfirm();
  const exigeComentario = estado !== null && estado !== 'aceptada';
  const faltaComentario = exigeComentario && comentario.trim() === '';
  const motivo = estado === null ? 'Elige un dictamen para continuar.' : faltaComentario ? 'Escribe el comentario para continuar.' : null;

  const guardar = async (e: EstadoDictamen, texto: string | null, prescribir = false): Promise<void> => {
    if ((await onGuardar(e, texto)) === true) {
      Keyboard.dismiss();
      setAbierto(false);
      if (prescribir) onPrescribir?.();
    }
  };

  const enviar = (prescribir = false): void => {
    if (estado === null) return;
    const texto = comentario.trim() === '' ? null : comentario.trim();
    if (estado !== 'rechazada') {
      void guardar(estado, texto, prescribir && estado === 'aceptada');
      return;
    }
    void confirmar({
      titulo: '¿Rechazar la observación?',
      descripcion: 'El agricultor verá el rechazo y tu comentario. Podrás cambiar el dictamen después.',
      confirmar: 'Rechazar',
      variante: 'warning',
    }).then((ok) => {
      if (ok) void guardar(estado, texto);
    });
  };

  if (!abierto) {
    // Tras guardar (o con un dictamen ya emitido) no queda el formulario con el texto: la tarjeta
    // «Dictamen agronómico» muestra el resultado y aquí solo se ofrece cambiarlo.
    return (
      <Card testID="dictamen-emitido" className="gap-3">
        <Text variant="cuerpo">
          Tu dictamen está registrado arriba, en «Dictamen agronómico». Puedes cambiarlo si revisas nueva evidencia.
        </Text>
        <Button variant="outline" onPress={() => setAbierto(true)}>
          Cambiar dictamen
        </Button>
      </Card>
    );
  }

  return (
    <Card testID="dictamen-form">
      <CardHeader>
        <CardTitle>Emitir dictamen</CardTitle>
        <Text variant="meta">Se guarda en el teléfono y se envía al sincronizar.</Text>
      </CardHeader>
      <CardContent className="gap-4">
        <View className="gap-2" accessibilityRole="radiogroup">
          {OPCIONES.map((o) => (
            <RadioOption
              key={o}
              variante="relleno"
              seleccionada={estado === o}
              onPress={() => setEstado(o)}
              accessibilityLabel={ETIQUETA_REVISION[o]}
              accessibilityHint={DESCRIPCION_DICTAMEN[o]}
            >
              {/* Etiqueta y cuándo elegirla (QA 2026-12: las opciones no se entendían). */}
              <View className="gap-0.5 py-1">
                <Text className={cn('text-base font-semibold', estado === o ? 'text-primary-foreground' : 'text-foreground')}>
                  {ETIQUETA_REVISION[o]}
                </Text>
                <Text className={cn('text-sm leading-5', estado === o ? 'text-primary-foreground' : 'text-cuerpo')}>
                  {DESCRIPCION_DICTAMEN[o]}
                </Text>
              </View>
            </RadioOption>
          ))}
        </View>
        <FormField
          label={exigeComentario ? 'Comentario (obligatorio)' : 'Comentario (opcional)'}
          value={comentario}
          onChangeText={setComentario}
          multiline
          maxLength={2000}
          className="max-h-40"
          onFocus={onFocusComentario}
          error={faltaComentario ? 'Explica qué antecedentes faltan o por qué se rechaza.' : undefined}
        />
        {cambioExterno && (
          <Text variant="meta" className="text-warning-strong" testID="dictamen-cambio-externo">
            La observación cambió mientras escribías; revisa antes de guardar.
          </Text>
        )}
        <MensajeError>{error !== null ? mensajeVisible(error, 'guardar') : null}</MensajeError>
        {motivo !== null && (
          <Text variant="meta" className="text-center">
            {motivo}
          </Text>
        )}
        {estado === 'aceptada' && onPrescribir !== undefined ? (
          <>
            <Button loading={guardando} loadingText="Guardando dictamen…" disabled={motivo !== null} onPress={() => enviar(true)}>
              Aceptar y prescribir
            </Button>
            <Button variant="outline" disabled={guardando || motivo !== null} onPress={() => enviar()}>
              Solo aceptar
            </Button>
          </>
        ) : (
          <Button loading={guardando} loadingText="Guardando dictamen…" disabled={motivo !== null} onPress={() => enviar()}>
            Guardar dictamen
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
