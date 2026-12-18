/**
 * Config plugin: build de prueba en red local (sin USB ni Metro).
 *
 * Android bloquea el tráfico `http` en release. Si `EXPO_PUBLIC_PERMITIR_RED_LOCAL=true` y
 * `EXPO_PUBLIC_INFERENCE_API_URL` es `http://<IP privada>`, se agrega un
 * `network_security_config` que permite texto plano SOLO hacia esa IP (y hacia localhost,
 * para no romper el Development Build con Metro). El resto del tráfico sigue exigiendo TLS.
 * Sin la variable, el plugin no hace nada. Va como plugin porque `android/` se regenera con
 * `npx expo prebuild` y no está versionada (CLAUDE.md §5.7).
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const RED_PRIVADA = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

// Acceso dinámico a propósito: babel-preset-expo sustituye `process.env.EXPO_PUBLIC_*` estático.
const leer = (nombre) => (process.env[nombre] || '').trim();

function hostRedLocal() {
  if (leer('EXPO_PUBLIC_PERMITIR_RED_LOCAL') !== 'true') return null;
  const url = leer('EXPO_PUBLIC_INFERENCE_API_URL');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('withRedLocal: EXPO_PUBLIC_INFERENCE_API_URL no es una URL válida.');
  }
  if (parsed.protocol !== 'http:') return null; // https no necesita excepción.
  if (!RED_PRIVADA.test(parsed.hostname)) {
    throw new Error(
      `withRedLocal: ${parsed.hostname} no es una IP privada; el texto plano solo se permite en la LAN.`,
    );
  }
  return parsed.hostname;
}

function xml(host) {
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Generado por plugins/withRedLocal.js: build de prueba en red local. -->',
    '<network-security-config>',
    '  <base-config cleartextTrafficPermitted="false" />',
    '  <domain-config cleartextTrafficPermitted="true">',
    `    <domain includeSubdomains="false">${host}</domain>`,
    '    <domain includeSubdomains="false">localhost</domain>',
    '    <domain includeSubdomains="false">127.0.0.1</domain>',
    '  </domain-config>',
    '</network-security-config>',
    '',
  ].join('\n');
}

module.exports = function withRedLocal(config) {
  const host = hostRedLocal();
  if (host === null) return config;

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'network_security_config.xml'), xml(host));
      return cfg;
    },
  ]);

  return withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application[0];
    app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return cfg;
  });
};

module.exports.hostRedLocal = hostRedLocal;
module.exports.xml = xml;
