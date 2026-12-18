/**
 * Config plugin: splash nativo sin imagen central (solo el fondo #F8FAF9).
 *
 * En Android 12+ la API SplashScreen dibuja siempre `windowSplashScreenAnimatedIcon`; si no se
 * define, usa el ícono de la app (el «wireframe» por defecto). `expo-splash-screen` sin `image`
 * igual apunta a `@drawable/splashscreen_logo`. Este plugin escribe un drawable transparente
 * propio y lo fija como ícono del tema `Theme.App.SplashScreen`, además de borrar cualquier
 * `splashscreen_logo` que haya quedado de un prebuild anterior.
 *
 * Orden: debe ir ANTES de `expo-splash-screen` en `plugins` (los mods registrados después se
 * ejecutan primero), así su estilo se corrige al final. Va como plugin porque `android/` se
 * regenera con `npx expo prebuild` y no está versionada (CLAUDE.md §5.7).
 */
const fs = require('fs');
const path = require('path');
const { withAndroidStyles, withDangerousMod } = require('expo/config-plugins');

const DRAWABLE = 'splash_vacio';
const TEMA = 'Theme.App.SplashScreen';
const XML_VACIO = `<?xml version="1.0" encoding="utf-8"?>
<!-- withSplashSinIcono: ícono del splash transparente (sin imagen central). -->
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
  <solid android:color="@android:color/transparent" />
  <size android:width="1dp" android:height="1dp" />
</shape>
`;

/** Fija el ícono transparente (y el fondo) en el tema del splash. */
function aplicarEstilo(styles, color) {
  const lista = styles.resources.style ?? [];
  let tema = lista.find((s) => s.$ && s.$.name === TEMA);
  if (tema === undefined) {
    tema = { $: { name: TEMA, parent: 'Theme.SplashScreen' }, item: [] };
    lista.push(tema);
  }
  const items = (tema.item ?? []).filter(
    (i) => !['windowSplashScreenAnimatedIcon', 'windowSplashScreenBackground'].includes(i.$.name),
  );
  items.unshift(
    { $: { name: 'windowSplashScreenBackground' }, _: color },
    { $: { name: 'windowSplashScreenAnimatedIcon' }, _: `@drawable/${DRAWABLE}` },
  );
  tema.item = items;
  styles.resources.style = lista;
  return styles;
}

/** Escribe el drawable transparente y borra los `splashscreen_logo` de todas las densidades. */
function escribirRecursos(resDir) {
  const drawable = path.join(resDir, 'drawable');
  fs.mkdirSync(drawable, { recursive: true });
  fs.writeFileSync(path.join(drawable, `${DRAWABLE}.xml`), XML_VACIO);
  if (!fs.existsSync(resDir)) return;
  for (const carpeta of fs.readdirSync(resDir)) {
    if (!carpeta.startsWith('drawable')) continue;
    const dir = path.join(resDir, carpeta);
    for (const archivo of fs.readdirSync(dir)) {
      if (archivo.startsWith('splashscreen_logo.')) fs.rmSync(path.join(dir, archivo));
    }
  }
}

function withSplashSinIcono(config, { backgroundColor = '#F8FAF9' } = {}) {
  config = withAndroidStyles(config, (cfg) => {
    cfg.modResults = aplicarEstilo(cfg.modResults, backgroundColor);
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      escribirRecursos(path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res'));
      return cfg;
    },
  ]);
}

module.exports = withSplashSinIcono;
module.exports.aplicarEstilo = aplicarEstilo;
module.exports.escribirRecursos = escribirRecursos;
module.exports.DRAWABLE = DRAWABLE;
