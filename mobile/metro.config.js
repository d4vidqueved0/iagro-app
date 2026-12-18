// Metro con NativeWind: compila `global.css` (Tailwind 3). Parte de la configuración por defecto
// de Expo; los módulos nativos (SQLCipher, MapLibre) se configuran en app.config.ts, no aquí.
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
