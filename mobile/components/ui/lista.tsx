/**
 * Listados con `@shopify/flash-list` (skill agritech-ui-design: nunca `FlatList`). FlashList
 * recicla las celdas y reduce memoria en equipos de 4 GB.
 *
 * `cssInterop` traduce `className` y `contentContainerClassName` a estilos. El contenedor de
 * FlashList solo admite relleno (no `gap`): la separación entre filas va en `SeparadorLista`.
 */
import { FlashList } from '@shopify/flash-list';
import { cssInterop } from 'nativewind';
import { View } from 'react-native';

cssInterop(FlashList, { className: 'style', contentContainerClassName: 'contentContainerStyle' });

export { FlashList as Lista };

export function SeparadorLista() {
  return <View className="h-3" />;
}
