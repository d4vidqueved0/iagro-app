/**
 * Sección sin registros dentro de una ficha con varias secciones (skill §5, «estados vacíos
 * proporcionales»): una sola línea con borde discontinuo, en vez de una tarjeta vacía grande.
 * Con `accion` toda la fila es el botón (≥ 48 px) y la acción se lee a la derecha.
 */
import { Plus, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

const CLASES = 'min-h-12 flex-row items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-3.5';

export function FilaVacia({
  texto,
  icono: Icono,
  accion,
  testID,
  className,
}: {
  texto: string;
  icono?: LucideIcon;
  accion?: { etiqueta: string; onPress: () => void };
  testID?: string;
  className?: string;
}) {
  const contenido = (
    <>
      {Icono !== undefined && <Icono size={20} color={paleta.meta} />}
      <Text variant="cuerpo" numberOfLines={1} className="flex-1">
        {texto}
      </Text>
      {accion !== undefined && (
        <View className="flex-row items-center gap-1">
          <Plus size={18} color={paleta.primary} />
          <Text className="text-sm font-semibold text-primary">{accion.etiqueta}</Text>
        </View>
      )}
    </>
  );
  if (accion === undefined) {
    return (
      <View testID={testID} className={cn(CLASES, className)}>
        {contenido}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${texto}. ${accion.etiqueta}`}
      onPress={accion.onPress}
      className={cn(CLASES, 'active:bg-muted', className)}
    >
      {contenido}
    </Pressable>
  );
}
