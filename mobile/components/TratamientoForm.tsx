import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { FormField } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { DatePickerField } from '@/components/ui/date-picker-field';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { Label } from '@/components/ui/label';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { RadioOption } from '@/components/ui/radio-option';
import { Text as Texto } from '@/components/ui/text';
import { mensajeVisible } from '@/lib/mensajes';
import { formatearFechaHora } from '@/services/format';
import { hoyIso } from '@/services/validation';
import type { TratamientoForm as Valores } from '@/services/validacionTratamiento';
import type { ObservacionLocal } from '@/types/local';

interface Props {
  inicial?: Partial<Valores>;
  observaciones: readonly ObservacionLocal[];
  errores: Partial<Record<string, string>>;
  errorGeneral: string | null;
  guardando: boolean;
  titulo: string;
  onGuardar: (valores: Valores) => void;
  /** Al inicio del contenido (p. ej. estado de sincronización). */
  encabezado?: ReactNode;
  /** Al final del contenido desplazable (p. ej. «Eliminar tratamiento»). */
  pie?: ReactNode;
  /** Fijo arriba (p. ej. `OfflineBanner`). */
  cabecera?: ReactNode;
}

/**
 * Registro de tratamiento fitosanitario. Nunca se rellena con resultados de IA ni sugiere
 * productos: el tratamiento lo define un profesional agronómico.
 * UX Etapa C: aviso oficial (`DisclaimerBanner`), teclado gestionado y «Guardar» fijo al pie.
 */
export function TratamientoForm({
  inicial,
  observaciones,
  errores,
  errorGeneral,
  guardando,
  titulo,
  onGuardar,
  encabezado,
  pie,
  cabecera,
}: Props) {
  const [producto, setProducto] = useState(inicial?.producto ?? '');
  const [ingrediente, setIngrediente] = useState(inicial?.ingrediente ?? '');
  const [dosis, setDosis] = useState(inicial?.dosis ?? '');
  const [fecha, setFecha] = useState(inicial?.fecha ?? hoyIso());
  const [notas, setNotas] = useState(inicial?.notas ?? '');
  const [observacionId, setObservacionId] = useState<string | null>(inicial?.observacion_id ?? null);

  const opciones: { id: string | null; texto: string }[] = [
    { id: null, texto: 'Sin observación asociada' },
    ...observaciones.map((o) => ({
      id: o.id,
      texto: `${formatearFechaHora(o.fecha_observacion)} · ${o.notas ?? 'Sin notas'}`,
    })),
  ];

  return (
    <PantallaFormulario
      cabecera={cabecera}
      pie={
        <Button
          loading={guardando}
          loadingText="Guardando…"
          onPress={() => onGuardar({ producto, ingrediente, dosis, fecha, notas, observacion_id: observacionId })}
        >
          {titulo}
        </Button>
      }
    >
      {encabezado}
      <DisclaimerBanner variant="ia" compacto />
      <Texto variant="meta">Registra aquí solo tratamientos indicados por un profesional agronómico.</Texto>
      <FormField label="Producto comercial" value={producto} onChangeText={setProducto} error={errores.producto} maxLength={200} />
      <FormField
        label="Ingrediente activo (opcional)"
        value={ingrediente}
        onChangeText={setIngrediente}
        error={errores.ingrediente}
        maxLength={200}
      />
      <FormField
        label="Dosis (opcional)"
        value={dosis}
        onChangeText={setDosis}
        placeholder="Ej.: 0,5 L/ha"
        error={errores.dosis}
        maxLength={100}
      />
      <DatePickerField
        label="Fecha de aplicación"
        value={fecha === '' ? null : fecha}
        onChange={(iso) => setFecha(iso ?? '')}
        maximumDate={new Date()}
        error={errores.fecha}
      />
      <FormField label="Notas (opcional)" value={notas} onChangeText={setNotas} multiline error={errores.notas} />

      <View className="gap-2" accessibilityRole="radiogroup">
        <Label>Observación relacionada</Label>
        {opciones.map((o) => (
          <RadioOption
            key={o.id ?? 'ninguna'}
            seleccionada={o.id === observacionId}
            numberOfLines={2}
            onPress={() => setObservacionId(o.id)}
          >
            {o.texto}
          </RadioOption>
        ))}
        <MensajeError variante="campo">{errores.observacion}</MensajeError>
      </View>

      <MensajeError>{errorGeneral !== null ? mensajeVisible(errorGeneral, 'guardar') : null}</MensajeError>
      {pie !== undefined && <View className="mt-2 gap-2 border-t border-border pt-5">{pie}</View>}
    </PantallaFormulario>
  );
}
