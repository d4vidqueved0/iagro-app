/**
 * Variedad de trigo (obligatoria) como selección cerrada; «Otra variedad» muestra debajo un campo
 * de texto para escribir el nombre. Entrega siempre un string (vacío mientras no se elija), así
 * que quien lo usa valida con `esVariedadValida` y muestra `error`.
 */
import { useState } from 'react';
import { View } from 'react-native';

import { Input } from '@/components/ui/input';
import { MensajeError } from '@/components/ui/mensaje-error';
import { Select } from '@/components/ui/select';
import { OPCIONES_VARIEDAD, OTRA_VARIEDAD, separarVariedad, unirVariedad } from '@/lib/variedadesTrigo';

interface VariedadTrigoFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  testID?: string;
  error?: string | undefined;
}

export function VariedadTrigoField({ label, value, onChange, testID, error }: VariedadTrigoFieldProps) {
  // Solo al montar: un valor fuera de la lista deja «Otra variedad» elegida con el texto relleno.
  const [inicial] = useState(() => separarVariedad(value));
  const [seleccion, setSeleccion] = useState<string | null>(inicial.seleccion);
  const [personalizada, setPersonalizada] = useState(inicial.personalizada);

  const elegir = (opcion: string): void => {
    setSeleccion(opcion);
    onChange(unirVariedad(opcion, personalizada));
  };

  const escribir = (texto: string): void => {
    setPersonalizada(texto);
    onChange(unirVariedad(OTRA_VARIEDAD, texto));
  };

  return (
    <View className="gap-2">
      <Select
        label={label}
        opciones={OPCIONES_VARIEDAD}
        value={seleccion}
        onChange={elegir}
        placeholder="Elige la variedad"
        testID={testID}
        error={seleccion === OTRA_VARIEDAD ? undefined : error}
      />
      {seleccion === OTRA_VARIEDAD ? (
        <Input
          className="min-h-12"
          value={personalizada}
          onChangeText={escribir}
          placeholder="Nombre de la variedad"
          accessibilityLabel="Nombre de la variedad"
          maxLength={120}
          autoCapitalize="words"
          invalido={error !== undefined}
        />
      ) : null}
      {seleccion === OTRA_VARIEDAD && error !== undefined ? <MensajeError variante="campo">{error}</MensajeError> : null}
    </View>
  );
}
