/**
 * Riesgo climático guardado por predio (tabla local `riesgo_climatico`, migración 7).
 * Solo local: no pasa por `sync_queue` (CLAUDE.md §5.12).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  NIVELES_RIESGO,
  type HoraPronostico,
  type NivelRiesgo,
  type RiesgoGuardado,
  type VentanaRiesgo,
} from '@/types/riesgo';

interface FilaRiesgo {
  predio_id: string;
  consultado_at: string;
  lat_consulta: number;
  lng_consulta: number;
  nivel: string;
  horas_favorables: number;
  ventanas: string;
  horas: string;
  notificadas: string;
}

function leerJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const numONull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function leerVentanas(raw: string): VentanaRiesgo[] {
  const v = leerJson(raw);
  if (!Array.isArray(v)) return [];
  return v.filter(esObjeto).flatMap((x) =>
    typeof x.inicio === 'string' && typeof x.fin === 'string' && typeof x.horas === 'number'
      ? [{ inicio: x.inicio, fin: x.fin, horas: x.horas, alta: x.alta === true }]
      : [],
  );
}

function leerHoras(raw: string): HoraPronostico[] {
  const v = leerJson(raw);
  if (!Array.isArray(v)) return [];
  return v.filter(esObjeto).flatMap((x) =>
    typeof x.hora === 'string'
      ? [
          {
            hora: x.hora,
            temperatura: numONull(x.temperatura),
            humedad_relativa: numONull(x.humedad_relativa),
            precipitacion: numONull(x.precipitacion),
          },
        ]
      : [],
  );
}

function leerTextos(raw: string): string[] {
  const v = leerJson(raw);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function esNivel(v: string): v is NivelRiesgo {
  return (NIVELES_RIESGO as readonly string[]).includes(v);
}

export async function getRiesgo(
  db: Pick<SQLiteDatabase, 'getFirstAsync'>,
  predioId: string,
): Promise<RiesgoGuardado | null> {
  const fila = await db.getFirstAsync<FilaRiesgo>('SELECT * FROM riesgo_climatico WHERE predio_id = ?;', predioId);
  if (fila === null || !esNivel(fila.nivel)) return null;
  return {
    predioId: fila.predio_id,
    consultadoAt: fila.consultado_at,
    latConsulta: fila.lat_consulta,
    lngConsulta: fila.lng_consulta,
    nivel: fila.nivel,
    horasFavorables: fila.horas_favorables,
    ventanas: leerVentanas(fila.ventanas),
    horas: leerHoras(fila.horas),
    notificadas: leerTextos(fila.notificadas),
  };
}

export async function guardarRiesgo(db: Pick<SQLiteDatabase, 'runAsync'>, r: RiesgoGuardado): Promise<void> {
  await db.runAsync(
    `INSERT INTO riesgo_climatico
       (predio_id, consultado_at, lat_consulta, lng_consulta, nivel, horas_favorables, ventanas, horas, notificadas)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (predio_id) DO UPDATE SET
       consultado_at = excluded.consultado_at, lat_consulta = excluded.lat_consulta,
       lng_consulta = excluded.lng_consulta, nivel = excluded.nivel,
       horas_favorables = excluded.horas_favorables, ventanas = excluded.ventanas,
       horas = excluded.horas, notificadas = excluded.notificadas;`,
    r.predioId,
    r.consultadoAt,
    r.latConsulta,
    r.lngConsulta,
    r.nivel,
    r.horasFavorables,
    JSON.stringify(r.ventanas),
    JSON.stringify(r.horas),
    JSON.stringify(r.notificadas),
  );
}
