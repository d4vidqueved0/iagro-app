/**
 * Imagen de la app sobre `expo-image` (skill agritech-ui-design: nunca `Image` de react-native).
 * `expo-image` no es un componente de React Native, así que NativeWind necesita `cssInterop`
 * para traducir `className` a `style`.
 *
 * Privacidad (CLAUDE.md §5.2): una foto descifrada se muestra con `cachePolicy="memory"`; el
 * JPEG en claro nunca debe quedar en el caché de disco de expo-image.
 */
import { Image as ExpoImage } from 'expo-image';
import { cssInterop } from 'nativewind';

cssInterop(ExpoImage, { className: 'style' });

export const Image = ExpoImage;
