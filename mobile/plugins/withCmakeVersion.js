/**
 * Config plugin: fija la versión de CMake del módulo `app` de Android.
 *
 * El CMake 3.22.1 que trae el SDK usa ninja 1.10, que no admite rutas de más de 260
 * caracteres en Windows; algunas rutas de codegen (p. ej. react-native-gesture-handler)
 * superan ese límite. CMake ≥ 3.31 incluye ninja ≥ 1.12, que sí las admite (con
 * LongPathsEnabled=1 en Windows). Va como plugin porque `android/` se regenera con
 * `npx expo prebuild` y no está versionada (CLAUDE.md §5.7).
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARCA = '// withCmakeVersion';

function aplicar(gradle, version) {
  if (gradle.includes(MARCA)) return gradle;
  const bloque = [
    `    ${MARCA}: ninja >= 1.12 admite rutas > 260 caracteres en Windows.`,
    '    externalNativeBuild {',
    '        cmake {',
    `            version "${version}"`,
    '        }',
    '    }',
    '',
  ].join('\n');
  const ancla = /^android\s*\{\s*$/m;
  if (!ancla.test(gradle)) {
    throw new Error('withCmakeVersion: no se encontró el bloque `android {` en app/build.gradle');
  }
  return gradle.replace(ancla, (m) => `${m}\n${bloque}`);
}

module.exports = function withCmakeVersion(config, { version = '3.31.6' } = {}) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withCmakeVersion: solo se admite app/build.gradle en Groovy');
    }
    cfg.modResults.contents = aplicar(cfg.modResults.contents, version);
    return cfg;
  });
};

module.exports.aplicar = aplicar;
