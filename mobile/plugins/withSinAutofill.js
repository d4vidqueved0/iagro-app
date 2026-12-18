/**
 * Config plugin: sin Autofill de Android en la ventana de `MainActivity`.
 *
 * Al iniciar sesión, los campos de correo y contraseña desaparecen al entrar a Inicio. Android
 * cierra entonces la sesión de Autofill y Google Password Manager ofrece «¿Guardar contraseña?».
 * Los campos ya llevan `importantForAutofill="no"` (`PROPS_SIN_AUTOFILL`), pero en RN esa prop
 * solo existe en `TextInput`, no en `View`. Este plugin marca la vista raíz con
 * `IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS` (API 26+), así que ninguna vista de la app abre
 * una sesión de Autofill. Va como plugin porque `android/` se regenera con `npx expo prebuild` y
 * no está versionada (CLAUDE.md §5.7).
 */
const { withMainActivity } = require('expo/config-plugins');

const MARCA = '// withSinAutofill';

const LINEA = `
    ${MARCA}: sin Autofill (evita el diálogo «¿Guardar contraseña?» de Google tras iniciar sesión).
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      window.decorView.importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
    }`;

function aplicar(contenido) {
  if (contenido.includes(MARCA)) return contenido;
  const llamada = /super\.onCreate\([^)]*\)[ \t]*;?/.exec(contenido);
  if (llamada === null) {
    throw new Error('withSinAutofill: MainActivity no llama a super.onCreate; integrar a mano');
  }
  const fin = llamada.index + llamada[0].length;
  return `${contenido.slice(0, fin)}${LINEA}${contenido.slice(fin)}`;
}

function withSinAutofill(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('withSinAutofill: solo se admite MainActivity en Kotlin');
    }
    cfg.modResults.contents = aplicar(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withSinAutofill;
module.exports.aplicar = aplicar;
