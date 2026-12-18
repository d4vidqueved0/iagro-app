/**
 * Riesgo climático de roya amarilla (Bloque 4, CLAUDE.md §5.12). Orientativo: recomienda
 * aumentar la frecuencia de inspección y nunca autoriza tratamientos.
 */
export const NIVELES_RIESGO = ['bajo', 'moderado', 'alto'] as const;
export type NivelRiesgo = (typeof NIVELES_RIESGO)[number];

/** Una hora del pronóstico de Open-Meteo. `hora` en ISO-8601 UTC (`YYYY-MM-DDTHH:00Z`). */
export interface HoraPronostico {
  hora: string;
  temperatura: number | null;
  humedad_relativa: number | null;
  precipitacion: number | null;
}

/** Racha de horas favorables seguidas. `fin` es exclusivo (la hora siguiente a la última). */
export interface VentanaRiesgo {
  inicio: string;
  fin: string;
  horas: number;
  /** La racha alcanza el umbral de riesgo alto (`HORAS_RACHA_ALTO`). */
  alta: boolean;
}

export interface EvaluacionRiesgo {
  nivel: NivelRiesgo;
  ventanas: VentanaRiesgo[];
  horasFavorables: number;
}

/** Fila de la tabla local `riesgo_climatico` (migración 7), ya interpretada. */
export interface RiesgoGuardado extends EvaluacionRiesgo {
  predioId: string;
  consultadoAt: string;
  latConsulta: number;
  lngConsulta: number;
  horas: HoraPronostico[];
  /** Inicios de ventanas altas ya avisadas al instante (evita repetir el aviso). */
  notificadas: string[];
}

/**
 * Aviso de toda vista de riesgo (CLAUDE.md §5.12). Va junto al banner `clima` del
 * `DisclaimerBanner`, que agrega la atribución y la aclaración de humedad foliar.
 */
export const AVISO_RIESGO_CLIMATICO =
  'Clima favorable para la roya amarilla. Revisa tu cultivo con más frecuencia. Orientativo: no autoriza tratamientos.';

/** Nota breve junto a la atribución de Open-Meteo en la tarjeta de riesgo (skill §4). */
export const AVISO_RIESGO_BREVE = 'Alerta orientativa: no autoriza tratamientos.';

/** Texto corto de las notificaciones locales (incluye la aclaración de humedad foliar). */
export const AVISO_NOTIFICACION_RIESGO =
  'Revisa tu cultivo. Orientativo (pronóstico, no mide humedad foliar): no autoriza tratamientos.';

export const ETIQUETA_NIVEL: Record<NivelRiesgo, string> = {
  bajo: 'Riesgo bajo',
  moderado: 'Riesgo moderado',
  alto: 'Riesgo alto',
};
