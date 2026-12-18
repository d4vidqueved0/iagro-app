/**
 * Barra de búsqueda de Gestión (QA 2026-12) y, en Tratamientos, el filtro por estado. La búsqueda
 * cubre producto, ingrediente activo, N° de registro SAG y predio.
 */
import { Search, X } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Input } from '@/components/ui/input';
import { Segmentos } from '@/components/ui/segmentos';
import { paleta } from '@/lib/paleta';
import { ETIQUETA_FILTRO_TRATAMIENTO, type FiltroEstadoTratamiento } from '@/services/filtroTratamientos';

const OPCIONES_ESTADO = (Object.keys(ETIQUETA_FILTRO_TRATAMIENTO) as FiltroEstadoTratamiento[]).map((e) => ({
  valor: e,
  etiqueta: ETIQUETA_FILTRO_TRATAMIENTO[e],
}));

export function FiltrosGestion({
  texto,
  onTexto,
  placeholder,
  estado,
  onEstado,
}: {
  texto: string;
  onTexto: (t: string) => void;
  placeholder: string;
  /** Solo en Tratamientos. */
  estado?: FiltroEstadoTratamiento;
  onEstado?: (e: FiltroEstadoTratamiento) => void;
}) {
  return (
    <View className="gap-3 pb-3">
      <Input
        value={texto}
        onChangeText={onTexto}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        testID="buscar-gestion"
        rightElement={
          texto !== '' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Borrar búsqueda"
              onPress={() => onTexto('')}
              className="h-12 w-12 items-center justify-center active:opacity-60"
            >
              <X size={20} color={paleta.meta} />
            </Pressable>
          ) : (
            <View className="h-12 w-12 items-center justify-center">
              <Search size={20} color={paleta.meta} />
            </View>
          )
        }
      />
      {estado !== undefined && onEstado !== undefined && (
        <Segmentos opciones={OPCIONES_ESTADO} valor={estado} onCambiar={onEstado} />
      )}
    </View>
  );
}
