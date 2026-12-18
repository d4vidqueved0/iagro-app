/**
 * Riesgo climático preventivo de roya amarilla (Bloque 4, CLAUDE.md §5.12).
 *
 * Analiza el pronóstico horario de Open-Meteo (72 h) en las coordenadas del predio redondeadas a
 * 2 decimales. Una hora es favorable si 7 °C ≤ T ≤ 20 °C y (HR ≥ 85 % o precipitación > 0).
 * Las horas se piden y guardan en UTC (`timezone=GMT`); la UI las muestra en la hora del equipo.
 */
import { OPEN_METEO_TIMEOUT_MS, OPEN_METEO_URL, redondear, type FetchFn } from '@/services/openMeteo';
import type { EvaluacionRiesgo, HoraPronostico, NivelRiesgo, VentanaRiesgo } from '@/types/riesgo';

/** Umbrales del modelo de riesgo: única fuente (cambiarlos exige actualizar las pruebas). */
export const UMBRALES_RIESGO = {
  temperaturaMinC: 7,
  temperaturaMaxC: 20,
  humedadMinPct: 85,
  /** Racha mínima de horas favorables seguidas para el nivel alto (confirmado: 6 h). */
  horasRachaAlto: 6,
  horasPronostico: 72,
} as const;

/** Antigüedad máxima de la consulta guardada antes de refrescar con red. */
export const VIGENCIA_CONSULTA_MS = 3 * 3600_000;

const HORA_MS = 3600_000;

export function horaFavorable(h: HoraPronostico): boolean {
  const { temperatura: t, humedad_relativa: hr, precipitacion: pp } = h;
  if (t === null || t < UMBRALES_RIESGO.temperaturaMinC || t > UMBRALES_RIESGO.temperaturaMaxC) {
    return false;
  }
  return (hr !== null && hr >= UMBRALES_RIESGO.humedadMinPct) || (pp !== null && pp > 0);
}

function sumarHora(iso: string): string {
  return new Date(new Date(iso).getTime() + HORA_MS).toISOString().replace(':00.000Z', 'Z');
}

/** Función pura: nivel, rachas favorables y total de horas favorables. */
export function evaluarRiesgo(horas: readonly HoraPronostico[]): EvaluacionRiesgo {
  const ordenadas = [...horas].sort((a, b) => a.hora.localeCompare(b.hora));
  const ventanas: VentanaRiesgo[] = [];
  let actual: { inicio: string; ultima: string; horas: number } | null = null;

  const cerrar = () => {
    if (actual === null) return;
    ventanas.push({
      inicio: actual.inicio,
      fin: sumarHora(actual.ultima),
      horas: actual.horas,
      alta: actual.horas >= UMBRALES_RIESGO.horasRachaAlto,
    });
    actual = null;
  };

  for (const h of ordenadas) {
    if (!horaFavorable(h)) {
      cerrar();
      continue;
    }
    // Un hueco en la serie (hora faltante) corta la racha.
    const consecutiva =
      actual !== null && new Date(h.hora).getTime() - new Date(actual.ultima).getTime() === HORA_MS;
    if (actual !== null && consecutiva) {
      actual.ultima = h.hora;
      actual.horas += 1;
    } else {
      cerrar();
      actual = { inicio: h.hora, ultima: h.hora, horas: 1 };
    }
  }
  cerrar();

  const horasFavorables = ventanas.reduce((n, v) => n + v.horas, 0);
  const nivel: NivelRiesgo = ventanas.some((v) => v.alta) ? 'alto' : horasFavorables > 0 ? 'moderado' : 'bajo';
  return { nivel, ventanas, horasFavorables };
}

export function construirUrlPronostico(lat: number, lng: number): string {
  const params = [
    `latitude=${redondear(lat)}`,
    `longitude=${redondear(lng)}`,
    'hourly=temperature_2m,relative_humidity_2m,precipitation',
    'forecast_days=4',
    'timezone=GMT',
  ];
  return `${OPEN_METEO_URL}?${params.join('&')}`;
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(serie: unknown, i: number): number | null {
  if (!Array.isArray(serie)) return null;
  const v: unknown = serie[i];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Extrae las horas desde la hora actual (truncada) hasta 72 h después.
 * Devuelve `null` si la respuesta no tiene el formato esperado.
 */
export function parsearPronostico(json: unknown, now: Date): HoraPronostico[] | null {
  if (!esObjeto(json) || !esObjeto(json.hourly)) return null;
  const { hourly } = json;
  const tiempos: unknown = hourly.time;
  if (!Array.isArray(tiempos)) return null;
  const desde = Math.floor(now.getTime() / HORA_MS) * HORA_MS;
  const hasta = desde + UMBRALES_RIESGO.horasPronostico * HORA_MS;
  const horas: HoraPronostico[] = [];
  tiempos.forEach((t: unknown, i: number) => {
    if (typeof t !== 'string') return;
    const ms = new Date(`${t}Z`).getTime();
    if (Number.isNaN(ms) || ms < desde || ms >= hasta) return;
    horas.push({
      hora: `${t}Z`,
      temperatura: num(hourly.temperature_2m, i),
      humedad_relativa: num(hourly.relative_humidity_2m, i),
      precipitacion: num(hourly.precipitation, i),
    });
  });
  return horas.length > 0 ? horas : null;
}

export type ResultadoRiesgo =
  | {
      kind: 'ok';
      evaluacion: EvaluacionRiesgo;
      horas: HoraPronostico[];
      consultadoAt: string;
      latConsulta: number;
      lngConsulta: number;
    }
  | { kind: 'error'; mensaje: string };

export interface RiesgoDeps {
  fetchFn?: FetchFn;
  now?: () => Date;
  timeoutMs?: number;
}

export async function consultarRiesgo(
  lat: number,
  lng: number,
  { fetchFn = fetch as unknown as FetchFn, now = () => new Date(), timeoutMs = OPEN_METEO_TIMEOUT_MS }: RiesgoDeps = {},
): Promise<ResultadoRiesgo> {
  const ahora = now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(construirUrlPronostico(lat, lng), { signal: controller.signal });
    if (!res.ok) return { kind: 'error', mensaje: `Open-Meteo respondió HTTP ${res.status}` };
    const horas = parsearPronostico(await res.json(), ahora);
    if (horas === null) return { kind: 'error', mensaje: 'Respuesta de Open-Meteo sin pronóstico horario' };
    return {
      kind: 'ok',
      evaluacion: evaluarRiesgo(horas),
      horas,
      consultadoAt: ahora.toISOString(),
      latConsulta: redondear(lat),
      lngConsulta: redondear(lng),
    };
  } catch (error) {
    return { kind: 'error', mensaje: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

/** La consulta guardada sigue vigente (menos de 3 h y mismas coordenadas redondeadas). */
export function consultaVigente(
  guardado: { consultadoAt: string; latConsulta: number; lngConsulta: number } | null,
  lat: number,
  lng: number,
  now: Date,
): boolean {
  if (guardado === null) return false;
  const edad = now.getTime() - new Date(guardado.consultadoAt).getTime();
  return (
    edad >= 0 &&
    edad < VIGENCIA_CONSULTA_MS &&
    guardado.latConsulta === redondear(lat) &&
    guardado.lngConsulta === redondear(lng)
  );
}
