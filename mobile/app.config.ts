import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'IAgro',
  slug: 'roya-trigo',
  scheme: 'royatrigo',
  version: '1.0.0',
  orientation: 'portrait',
  // Marca IAgro: el logo solo representa la app desde fuera (launcher), no dentro de la UI.
  icon: './assets/images/logo-iagro.png',
  // Sin modo oscuro (skill agritech-ui-design): los diálogos nativos (fecha, alertas) siguen el
  // tema claro de la app aunque el teléfono use tema oscuro (UI-3). Lo aplica expo-system-ui.
  userInterfaceStyle: 'light',
  // Fondo raíz: evita el destello blanco/negro entre el splash y la primera pantalla.
  backgroundColor: '#F8FAF9',
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.royatrigo.app',
  },
  android: {
    package: 'com.royatrigo.app',
    // Datos fitosanitarios sensibles: evitar copias en la nube de Android.
    allowBackup: false,
    adaptiveIcon: {
      backgroundColor: '#F8FAF9',
      foregroundImage: './assets/images/logo-iagro.png',
    },
    predictiveBackGestureEnabled: false,
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.RECORD_AUDIO',
    ],
  },
  plugins: [
    'expo-router',
    // CMake ≥ 3.31 (ninja ≥ 1.12): rutas de codegen > 260 caracteres en Windows (CLAUDE.md §5.7).
    ['./plugins/withCmakeVersion', { version: '3.31.6' }],
    // Build de prueba en red local: http solo hacia la IP del backend (EXPO_PUBLIC_PERMITIR_RED_LOCAL).
    './plugins/withRedLocal',
    // Pantalla gris del release en Android 12/MIUI: el Choreographer principal deja de recibir frames.
    './plugins/withVigiaVsync',
    // Sin Autofill de Android: evita el diálogo «¿Guardar contraseña?» de Google al entrar a Inicio.
    './plugins/withSinAutofill',
    // Ícono redondo de Android (`android:roundIcon`) desde assets/images/logo-iagro-redondo.png.
    './plugins/withIconoRedondo',
    // Splash sin imagen central: ícono transparente en Android 12+ (sin el wireframe de Expo).
    // Debe ir ANTES de expo-splash-screen: los mods registrados después se ejecutan primero.
    ['./plugins/withSplashSinIcono', { backgroundColor: '#F8FAF9' }],
    // Splash nativo minimalista: solo el fondo #F8FAF9, sin `image`.
    ['expo-splash-screen', { backgroundColor: '#F8FAF9' }],
    // Mapa 3D (Fase 7): estilo offline local, sin tiles remotos (CLAUDE.md §5.7).
    '@maplibre/maplibre-react-native',
    // SQLCipher es obligatorio (CLAUDE.md §5.1). Solo funciona en Development Builds, no en Expo Go.
    ['expo-sqlite', { useSQLCipher: true }],
    'expo-secure-store',
    // Fotografías con caché controlada (skill agritech-ui-design; CLAUDE.md §5.9).
    'expo-image',
    // Tema claro forzado (userInterfaceStyle) y fondo raíz en Android (UX Etapa A, UI-3).
    'expo-system-ui',
    // Barra de navegación de Android (UX Etapa A): con edge-to-edge el fondo lo pone la app
    // (barra de pestañas blanca / lienzo #F8FAF9), así que se desactiva el velo de contraste y
    // los botones van oscuros desde el arranque. `dark` = contenido oscuro (como expo-status-bar;
    // así lo implementa el módulo nativo: `windowLightNavigationBar = style === 'dark'`).
    ['expo-navigation-bar', { enforceContrast: false, style: 'dark' }],
    // Selector de fecha nativo con el verde bosque de la paleta (UI-3): encabezado y día elegido
    // dejan el turquesa por defecto de Android.
    [
      '@react-native-community/datetimepicker',
      {
        android: {
          datePicker: {
            colorAccent: { light: '#1B4332' },
            colorControlActivated: { light: '#1B4332' },
            colorControlHighlight: { light: '#E3EDE7' },
          },
        },
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'La app usa tu ubicación para georreferenciar predios y observaciones de campo.',
        isAndroidBackgroundLocationEnabled: false,
        isAndroidForegroundServiceEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
    [
      'expo-image-picker',
      {
        cameraPermission:
          'La app usa la cámara para fotografiar hojas de trigo y registrar evidencias de campo.',
        photosPermission: false,
        microphonePermission: false,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
};

export default config;
