/**
 * Base de TODO texto de la app: `Text` y `TextInput` de react-native con el tamaño de letra
 * elegido en Cuenta (`hooks/useEscalaTexto`). Solo crece el texto: márgenes y alturas mínimas
 * quedan igual, así que los contenedores deben usar `min-h-*` / `min-w-*`, no medidas fijas.
 *
 * `cssInterop(…, { className: 'style' })` hace que NativeWind entregue aquí las clases ya
 * resueltas como `style`; así se respeta cualquier `text-*` de quien llama y solo se multiplica
 * `fontSize` y `lineHeight`. `maxFontSizeMultiplier` limita la escala del sistema para que la
 * suma de ambas no pase de `ESCALA_TEXTO_MAXIMA`. Prohibido importar `Text`/`TextInput` de
 * react-native fuera de este archivo (`__tests__/estilos.test.ts`).
 */
import { cssInterop } from 'nativewind';
import {
  Text as RNText,
  TextInput as RNTextInput,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';

import { ESCALA_TEXTO_MAXIMA, useEscalaTexto } from '@/hooks/useEscalaTexto';

/** Tamaño por defecto de react-native cuando el estilo no fija `fontSize`. */
const TAMANO_POR_DEFECTO = 14;

function aplanar(style: StyleProp<TextStyle>): TextStyle {
  if (style === null || style === undefined || style === false) return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map((s: StyleProp<TextStyle>) => aplanar(s))) as TextStyle;
  return typeof style === 'object' ? (style as TextStyle) : {};
}

/**
 * Altura de línea mínima respecto del tamaño. Las fuentes del sistema de algunos teléfonos
 * (MIUI: MiSans) son más altas que Roboto: con `text-3xl` (línea = 1,2 × tamaño) Android
 * recortaba arriba y abajo letras como «IAgro» (QA 2026-12). 1,35 cubre esas fuentes y no
 * cambia el texto de cuerpo, que ya va holgado (`leading-5` = 1,43).
 */
export const ALTURA_LINEA_MINIMA = 1.35;

/**
 * Estilo con `fontSize` y `lineHeight` multiplicados por la escala y con la altura de línea
 * mínima. Sin nada que corregir devuelve el mismo estilo (sin copiarlo).
 */
export function escalarEstilo(style: StyleProp<TextStyle>, escala: number): StyleProp<TextStyle> {
  const plano = aplanar(style);
  const linea = typeof plano.lineHeight === 'number' ? plano.lineHeight : null;
  const tamano = plano.fontSize ?? TAMANO_POR_DEFECTO;
  const lineaCorta = linea !== null && linea < tamano * ALTURA_LINEA_MINIMA;
  if (escala === 1 && !lineaCorta) return style;
  const nuevoTamano = tamano * escala;
  return {
    ...plano,
    ...(escala !== 1 || plano.fontSize !== undefined ? { fontSize: nuevoTamano } : {}),
    ...(linea !== null ? { lineHeight: Math.max(linea * escala, nuevoTamano * ALTURA_LINEA_MINIMA) } : {}),
  };
}

function useEscalaEfectiva(escalaMaxima: number): { escala: number; maxFontSizeMultiplier: number } {
  const escala = Math.min(useEscalaTexto().escala, escalaMaxima);
  return { escala, maxFontSizeMultiplier: Math.max(1, escalaMaxima / escala) };
}

interface ConTope {
  className?: string;
  /**
   * Tope del tamaño total (sistema × app) para textos en espacios fijos, p. ej. la barra de
   * pestañas. Por defecto `ESCALA_TEXTO_MAXIMA`.
   */
  escalaMaxima?: number;
}

export type TextoBaseProps = TextProps & ConTope;

export function TextoBase({ style, maxFontSizeMultiplier, escalaMaxima = ESCALA_TEXTO_MAXIMA, ...props }: TextoBaseProps) {
  const e = useEscalaEfectiva(escalaMaxima);
  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? e.maxFontSizeMultiplier}
      style={escalarEstilo(style, e.escala)}
      {...props}
    />
  );
}

export type CampoTextoBaseProps = TextInputProps & ConTope;

export function CampoTextoBase({
  style,
  maxFontSizeMultiplier,
  escalaMaxima = ESCALA_TEXTO_MAXIMA,
  ...props
}: CampoTextoBaseProps) {
  const e = useEscalaEfectiva(escalaMaxima);
  return (
    <RNTextInput
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? e.maxFontSizeMultiplier}
      style={escalarEstilo(style, e.escala)}
      {...props}
    />
  );
}

cssInterop(TextoBase, { className: 'style' });
cssInterop(CampoTextoBase, { className: 'style' });
