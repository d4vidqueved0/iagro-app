/**
 * Cliente Open-Meteo Forecast API (CLAUDE.md §2 y §5.6). Solo se envían coordenadas
 * redondeadas a 2 decimales (~1 km): ningún dato del usuario sale hacia el tercero.
 */
import type { ClimaSnapshot, ResultadoClima } from '@/types/clima';

export const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
export const OPEN_METEO_TIMEOUT_MS = 8_000;
/** Ventana pasada que cubre la Forecast API (`past_days` ≤ 92). */
export const MAX_DIAS_PASADOS = 92;
const VARIABLES = ['temperature_2m', 'relative_humidity_2m', 'precipitation'] as const;

export type FetchFn = (url: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

export function redondear(coord: number): number {
  return Math.round(coord * 100) / 100;
}

/** Hora UTC truncada en el formato de `start_hour`/`end_hour` (`YYYY-MM-DDTHH:00`). */
export function horaUtc(fechaIso: string): string | null {
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return null;
  return `${fecha.toISOString().slice(0, 13)}:00`;
}

export function dentroDeVentana(fechaIso: string, now: Date): boolean {
  const t = new Date(fechaIso).getTime();
  if (Number.isNaN(t)) return false;
  const limite = now.getTime() - MAX_DIAS_PASADOS * 24 * 3600_000;
  return t >= limite && t <= now.getTime() + 3600_000;
}

export function construirUrl(lat: number, lng: number, hora: string): string {
  const params = [
    `latitude=${redondear(lat)}`,
    `longitude=${redondear(lng)}`,
    `hourly=${VARIABLES.join(',')}`,
    'timezone=GMT',
    `start_hour=${hora}`,
    `end_hour=${hora}`,
  ];
  return `${OPEN_METEO_URL}?${params.join('&')}`;
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function valorEn(serie: unknown, i: number): number | null {
  if (!Array.isArray(serie)) return null;
  const v: unknown = serie[i];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function unidad(units: Record<string, unknown>, clave: string, defecto: string): string {
  const v = units[clave];
  return typeof v === 'string' ? v : defecto;
}

/** Valida la respuesta y extrae la hora pedida. Devuelve `null` si el formato no es el esperado. */
export function parsearRespuesta(
  json: unknown,
  hora: string,
  lat: number,
  lng: number,
  consultadoEn: Date,
): ClimaSnapshot | null {
  if (!esObjeto(json) || !esObjeto(json.hourly)) return null;
  const { hourly } = json;
  if (!Array.isArray(hourly.time)) return null;
  const i = hourly.time.indexOf(hora);
  if (i < 0) return null;
  const units = esObjeto(json.hourly_units) ? json.hourly_units : {};
  const snapshot: ClimaSnapshot = {
    temperatura: valorEn(hourly.temperature_2m, i),
    humedad_relativa: valorEn(hourly.relative_humidity_2m, i),
    precipitacion: valorEn(hourly.precipitation, i),
    hora_dato: `${hora}Z`,
    timestamp_consulta: consultadoEn.toISOString(),
    lat_consulta: redondear(lat),
    lng_consulta: redondear(lng),
    fuente: 'open-meteo',
    unidades: {
      temperatura: unidad(units, 'temperature_2m', '°C'),
      humedad_relativa: unidad(units, 'relative_humidity_2m', '%'),
      precipitacion: unidad(units, 'precipitation', 'mm'),
    },
  };
  const sinDatos =
    snapshot.temperatura === null &&
    snapshot.humedad_relativa === null &&
    snapshot.precipitacion === null;
  return sinDatos ? null : snapshot;
}

export interface ClimaDeps {
  fetchFn?: FetchFn;
  now?: () => Date;
  timeoutMs?: number;
}

export async function consultarClima(
  lat: number,
  lng: number,
  fechaIso: string,
  { fetchFn = fetch as unknown as FetchFn, now = () => new Date(), timeoutMs = OPEN_METEO_TIMEOUT_MS }: ClimaDeps = {},
): Promise<ResultadoClima> {
  const ahora = now();
  const hora = horaUtc(fechaIso);
  if (hora === null || !dentroDeVentana(fechaIso, ahora)) return { kind: 'fuera_de_rango' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(construirUrl(lat, lng, hora), { signal: controller.signal });
    if (!res.ok) {
      const transitorio = res.status >= 500 || res.status === 429;
      return { kind: 'error', transitorio, mensaje: `Open-Meteo respondió HTTP ${res.status}` };
    }
    const snapshot = parsearRespuesta(await res.json(), hora, lat, lng, ahora);
    return snapshot === null
      ? { kind: 'error', transitorio: false, mensaje: 'Respuesta de Open-Meteo sin datos para la hora pedida' }
      : { kind: 'ok', snapshot };
  } catch (error) {
    return {
      kind: 'error',
      transitorio: true,
      mensaje: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Lee el `clima_snapshot` guardado en SQLite (texto JSON) para mostrarlo en la UI. */
export function leerSnapshotGuardado(raw: string | null): ClimaSnapshot | null {
  if (raw === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!esObjeto(v) || v.fuente !== 'open-meteo' || typeof v.hora_dato !== 'string') return null;
  const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const units = esObjeto(v.unidades) ? v.unidades : {};
  return {
    temperatura: num(v.temperatura),
    humedad_relativa: num(v.humedad_relativa),
    precipitacion: num(v.precipitacion),
    hora_dato: v.hora_dato,
    timestamp_consulta: typeof v.timestamp_consulta === 'string' ? v.timestamp_consulta : '',
    lat_consulta: num(v.lat_consulta) ?? 0,
    lng_consulta: num(v.lng_consulta) ?? 0,
    fuente: 'open-meteo',
    unidades: {
      temperatura: unidad(units, 'temperatura', '°C'),
      humedad_relativa: unidad(units, 'humedad_relativa', '%'),
      precipitacion: unidad(units, 'precipitacion', 'mm'),
    },
  };
}
