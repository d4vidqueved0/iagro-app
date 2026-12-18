/**
 * Paleta para lectura bajo luz solar en terreno (CLAUDE.md §5.9). Fuente única: la usan
 * `tailwind.config.js` (clases NativeWind) y el código que necesita el color como valor, por
 * ejemplo el `color` de los íconos de lucide o el `placeholderTextColor` de un campo.
 *
 * El ámbar #D97706 sobre blanco tiene solo ~3,2:1 de contraste: úsalo como relleno o borde con
 * texto `warningForeground`; para texto ámbar sobre fondo claro usa `warningStrong`.
 * Estados (skill agritech-ui-design): pendiente `warning` sobre `warningSoft`, riesgo/rechazo
 * `destructive` sobre `destructiveSoft` y aprobado/sincronizado `success` sobre `successSoft`.
 */
const paleta = {
  background: '#F8FAF9',
  foreground: '#0F172A',
  card: '#FFFFFF',
  primary: '#1B4332',
  primaryForeground: '#FFFFFF',
  muted: '#F1F5F4',
  mutedForeground: '#475569',
  warning: '#D97706',
  warningForeground: '#0F172A',
  warningStrong: '#92400E',
  warningSoft: '#FEF3C7',
  destructive: '#DC2626',
  destructiveForeground: '#FFFFFF',
  destructiveSoft: '#FEE2E2',
  success: '#15803D',
  successSoft: '#DCFCE7',
  border: '#E2E8F0',
  input: '#CBD5E1',
  ring: '#1B4332',
  // Escala tipográfica (UX Etapa A): títulos, secciones, cuerpo y metadatos.
  titulo: '#0F172A',
  seccion: '#1E293B',
  cuerpo: '#334155',
  // ≥ #475569 (UI Etapa 1): ≈ 7,6:1 sobre blanco, legible al sol también en `text-xs`.
  meta: '#475569',
  /** Fondo suave del primario: indicador de la pestaña activa y chips seleccionados. */
  primarySoft: '#E3EDE7',
  /** Fondo del contenedor del mapa mientras carga o está en pausa (tono tierra claro). */
  fondoMapa: '#E9EDE4',
};

module.exports = { paleta };
