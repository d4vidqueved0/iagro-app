/**
 * Tailwind 3 para NativeWind 4. Los colores salen de `lib/paleta.js` (fuente única, también la
 * usan los íconos), optimizados para lectura bajo luz solar en terreno.
 * @type {import('tailwindcss').Config}
 */
const { paleta: p } = require('./lib/paleta');

module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: p.background,
        foreground: p.foreground,
        card: { DEFAULT: p.card, foreground: p.foreground },
        primary: { DEFAULT: p.primary, foreground: p.primaryForeground, soft: p.primarySoft },
        muted: { DEFAULT: p.muted, foreground: p.mutedForeground },
        warning: { DEFAULT: p.warning, foreground: p.warningForeground, strong: p.warningStrong, soft: p.warningSoft },
        destructive: { DEFAULT: p.destructive, foreground: p.destructiveForeground, soft: p.destructiveSoft },
        success: { DEFAULT: p.success, soft: p.successSoft },
        border: p.border,
        input: p.input,
        ring: p.ring,
        titulo: p.titulo,
        seccion: p.seccion,
        cuerpo: p.cuerpo,
        meta: p.meta,
        'fondo-mapa': p.fondoMapa,
      },
    },
  },
  plugins: [],
};
