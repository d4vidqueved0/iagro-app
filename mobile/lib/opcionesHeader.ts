/**
 * Header nativo de los Stack (UX Etapa A): fondo blanco, título 17/600 en `foreground`, flecha
 * de volver en el verde primario (48 px táctiles, los da el header nativo) y sin sombra. Son
 * opciones de estilo de React Navigation, que no admiten `className` (CLAUDE.md §5.9).
 */
import { paleta } from '@/lib/paleta';

export const OPCIONES_HEADER = {
  headerTitleAlign: 'center',
  headerStyle: { backgroundColor: paleta.card },
  headerTintColor: paleta.primary,
  headerTitleStyle: { color: paleta.foreground, fontSize: 17, fontWeight: '600' },
  headerShadowVisible: false,
  headerBackButtonDisplayMode: 'minimal',
} as const;
