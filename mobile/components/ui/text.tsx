/**
 * Escala tipográfica única de la app (UX Etapa A; skill agritech-ui-design). Los colores salen
 * de los tokens `titulo`, `seccion`, `cuerpo` y `meta` de `lib/paleta.js` (escala slate):
 *
 * | variante  | uso                              | clases                                       |
 * |-----------|----------------------------------|----------------------------------------------|
 * | titulo    | título de pantalla               | text-2xl font-bold tracking-tight            |
 * | seccion   | título de sección                | text-base font-semibold (seccion)            |
 * | tarjeta   | título de tarjeta o fila         | text-base font-semibold (titulo)             |
 * | cuerpo    | texto legible                    | text-sm leading-5 (cuerpo)                   |
 * | meta      | fechas, coordenadas, contadores  | text-xs font-medium (meta)                   |
 * | etiqueta  | rótulo de campo o dato           | text-sm font-semibold (seccion)              |
 *
 * `titulo` y `seccion` se anuncian como encabezado en TalkBack.
 */
import { cva, type VariantProps } from 'class-variance-authority';
import { TextoBase as RNText, type TextoBaseProps } from '@/components/ui/texto-base';
import { cn } from '@/lib/utils';

export const textVariants = cva('', {
  variants: {
    variant: {
      titulo: 'text-2xl font-bold tracking-tight text-titulo',
      seccion: 'text-base font-semibold text-seccion',
      tarjeta: 'text-base font-semibold text-titulo',
      cuerpo: 'text-sm leading-5 text-cuerpo',
      meta: 'text-xs font-medium text-meta',
      etiqueta: 'text-sm font-semibold text-seccion',
    },
  },
  defaultVariants: { variant: 'cuerpo' },
});

export type TextVariant = NonNullable<VariantProps<typeof textVariants>['variant']>;

export type TextProps = TextoBaseProps & VariantProps<typeof textVariants>;

const ES_ENCABEZADO: Partial<Record<TextVariant, true>> = { titulo: true, seccion: true };

export function Text({ variant, className, accessibilityRole, ...props }: TextProps) {
  const rol = accessibilityRole ?? (ES_ENCABEZADO[variant ?? 'cuerpo'] ? 'header' : undefined);
  return <RNText accessibilityRole={rol} className={cn(textVariants({ variant }), className)} {...props} />;
}
