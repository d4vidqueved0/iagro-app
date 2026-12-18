/**
 * Config plugin: ícono redondo de Android desde `assets/images/logo-iagro-redondo.png`.
 *
 * Expo no tiene un campo `roundIcon`: genera `ic_launcher_round` a partir del ícono adaptativo
 * (en API ≥ 26 gana su XML de `mipmap-anydpi-v26`). Este plugin copia los PNG ya reducidos de
 * `assets/android/ic_launcher_redondo/` (48 a 192 px, generados del logo redondo) como
 * `mipmap-<dpi>/ic_launcher_redondo.png` y apunta `android:roundIcon` a ellos. Usa un nombre
 * propio para no chocar con los recursos de Expo. Va como plugin porque `android/` se regenera
 * con `npx expo prebuild` (CLAUDE.md §5.7).
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RECURSO = 'ic_launcher_redondo';
const DENSIDADES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
const ORIGEN = path.join('assets', 'android', RECURSO);

function aplicarManifest(manifest) {
  const app = manifest.manifest.application?.[0];
  if (app === undefined) throw new Error('withIconoRedondo: AndroidManifest sin <application>');
  app.$['android:roundIcon'] = `@mipmap/${RECURSO}`;
  return manifest;
}

function copiarIconos(projectRoot, resDir) {
  for (const dpi of DENSIDADES) {
    const origen = path.join(projectRoot, ORIGEN, `mipmap-${dpi}.png`);
    if (!fs.existsSync(origen)) throw new Error(`withIconoRedondo: falta ${origen}`);
    const destino = path.join(resDir, `mipmap-${dpi}`);
    fs.mkdirSync(destino, { recursive: true });
    fs.copyFileSync(origen, path.join(destino, `${RECURSO}.png`));
  }
}

function withIconoRedondo(config) {
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = aplicarManifest(cfg.modResults);
    return cfg;
  });
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      copiarIconos(
        cfg.modRequest.projectRoot,
        path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res'),
      );
      return cfg;
    },
  ]);
}

module.exports = withIconoRedondo;
module.exports.aplicarManifest = aplicarManifest;
module.exports.copiarIconos = copiarIconos;
module.exports.RECURSO = RECURSO;
module.exports.DENSIDADES = DENSIDADES;
