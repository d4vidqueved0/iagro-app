/**
 * Snapshot horario guardado en `observaciones.clima_snapshot` (CLAUDE.md §5.6).
 * Fuente: Open-Meteo Forecast API (uso académico no comercial, CC BY 4.0).
 */
export interface ClimaSnapshot {
  [clave: string]: string | number | null | Record<string, string>;
  temperatura: number | null;
  humedad_relativa: number | null;
  precipitacion: number | null;
  /** Hora del dato en UTC (`YYYY-MM-DDTHH:00Z`). */
  hora_dato: string;
  /** Momento en que se consultó la API (ISO-8601 UTC). */
  timestamp_consulta: string;
  /** Coordenadas redondeadas enviadas a la API. */
  lat_consulta: number;
  lng_consulta: number;
  fuente: 'open-meteo';
  unidades: { temperatura: string; humedad_relativa: string; precipitacion: string };
}

export type ResultadoClima =
  | { kind: 'ok'; snapshot: ClimaSnapshot }
  /** La fecha está fuera de la ventana de la API (más de 92 días atrás o futura). */
  | { kind: 'fuera_de_rango' }
  | { kind: 'error'; transitorio: boolean; mensaje: string };
