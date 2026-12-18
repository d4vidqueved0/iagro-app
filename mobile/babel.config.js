// NativeWind 4 (CLAUDE.md §2 UI): JSX con `className` y transformación de clases Tailwind.
// babel-preset-expo agrega por su cuenta el plugin de react-native-worklets (Reanimated 4).
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
