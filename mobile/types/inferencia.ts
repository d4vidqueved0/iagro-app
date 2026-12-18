/**
 * Contrato de `POST /v1/predict` (backend/app/schemas/predict.py).
 * El orden de CLASES_MODELO es espejo de backend/app/ml/classes.py: actualizar ambos juntos.
 * Clases confirmadas con el checkpoint `effb0-2026-11-11-e11`.
 */

export const CLASES_MODELO = [
  'roya_parda',
  'sano',
  'carbon_volador',
  'septoria',
  'roya_amarilla',
] as const;

export type ClaseModelo = (typeof CLASES_MODELO)[number];

export const ETIQUETAS_CLASE: Readonly<Record<ClaseModelo, string>> = {
  roya_parda: 'Compatible con roya parda',
  sano: 'Sin signos visibles',
  carbon_volador: 'Compatible con carbón volador',
  septoria: 'Compatible con septoriosis',
  roya_amarilla: 'Compatible con roya amarilla',
};

/**
 * Vista del agricultor, centrada en la roya amarilla: las 5 clases se agrupan en 3. Las otras
 * enfermedades se suman en «otra afección» (nunca se re-normaliza entre dos clases). El
 * agrónomo sigue viendo las 5 clases para el diagnóstico diferencial.
 */
export const GRUPOS_VISTA = ['roya_amarilla', 'sano', 'otra_afeccion'] as const;

export type GrupoVista = (typeof GRUPOS_VISTA)[number];

export const ETIQUETAS_GRUPO: Readonly<Record<GrupoVista, string>> = {
  roya_amarilla: 'Compatible con roya amarilla',
  sano: 'Sin signos visibles',
  otra_afeccion: 'Otra afección foliar',
};

/** Mensaje informativo según el grupo con mayor probabilidad. */
export const MENSAJE_GRUPO: Readonly<Record<GrupoVista, string>> = {
  roya_amarilla: 'Posible roya amarilla. Un agrónomo debe confirmarlo.',
  sano: 'No se detectaron signos de roya amarilla en esta foto.',
  otra_afeccion:
    'No parece roya amarilla, pero la hoja muestra signos de otra afección foliar. Consulta a tu agrónomo.',
};

/** Texto de respaldo si el servidor no envía `aviso` (p. ej. predicción leída en local). */
export const TITULO_AVISO_ORIENTATIVO = 'Resultado orientativo · requiere validación profesional';

/** Texto obligatorio de la skill `agritech-ui-design` (vistas con IA o tratamientos). */
export const AVISO_ORIENTATIVO =
  'Predicción orientativa de apoyo. No constituye diagnóstico agronómico autónomo ni ' +
  'autoriza tratamientos sin validación profesional.';

/** Pie discreto de la leyenda del mapa 3D (skill §4): el estado deriva de la IA. */
export const AVISO_ORIENTATIVO_BREVE =
  'Estado orientativo derivado de la IA: requiere la validación de un agrónomo.';

/**
 * Prefijo de los rechazos de `POST /v1/predict` por foto no apta (espejo de
 * `backend/app/ml/calidad.py`): oscura, sobreexpuesta, plana, sin hoja o no concluyente.
 */
export const PREFIJO_FOTO_NO_APTA = 'Foto no apta: ';

/** Bajo este umbral el resultado se marca como poco concluyente. */
export const UMBRAL_CONFIANZA_BAJA = 0.6;

export interface ProbabilidadClase {
  clase: string;
  probabilidad: number;
}

export interface PredictResponse {
  prediccion_id: string;
  fotografia_id: string;
  clase_predicha: string;
  confianza: number;
  distribucion: ProbabilidadClase[];
  modelo_arquitectura: 'EfficientNetB0';
  checkpoint_version: string;
  aviso: string;
  desde_cache: boolean;
  created_at: string;
}

export type ErrorClasificacion =
  /** Sin sesión válida: hay que volver a iniciar sesión. */
  | 'sin_sesion'
  /** Red, timeout, 5xx: puede reintentarse más tarde. */
  | 'reintentable'
  /** 403/404/413/422 o respuesta malformada: reintentar no cambia el resultado. */
  | 'definitivo';

export type ResultadoClasificacion =
  | { ok: true; respuesta: PredictResponse }
  | {
      ok: false;
      tipo: ErrorClasificacion;
      status: number | null;
      mensaje: string;
      /** El backend rechazó la foto (no muestra una hoja clara): se pide tomar otra. */
      fotoNoApta?: boolean;
    };

export function etiquetaClase(clase: string): string {
  return (ETIQUETAS_CLASE as Readonly<Record<string, string>>)[clase] ?? clase;
}
