/**
 * Lecturas del Dashboard (Bloque 4). Solo lectura sobre la réplica local: no cambia consultas
 * existentes ni la cola (CLAUDE.md §5.10).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import { listBandejaRevision } from '@/db/repositories/bandeja';
import { listSubparcelasConEstado } from '@/db/repositories/subparcelas';
import { countPendientes } from '@/db/repositories/syncQueue';
import type { TipoEstado } from '@/services/geo/estadoSubparcela';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

/** Días sin control tras los cuales un tratamiento vigente pide un nuevo seguimiento. */
export const DIAS_SIN_CONTROL = 7;

export interface ControlPendiente {
  tratamiento_id: string;
  producto: string;
  estado: string;
  ultimo_control: string | null;
}

export interface AccionesPendientes {
  controles: ControlPendiente[];
  requiereAntecedentes: number;
  colaSinSincronizar: number;
}

export interface ResumenPredio {
  subparcelas: number;
  /** Suma de `area_hectareas` de las subparcelas (respaldo si el predio no tiene superficie). */
  areaHa: number;
  porEstado: Record<TipoEstado, number>;
}

/**
 * Tratamientos `prescrito`/`aplicado` del predio sin control de seguimiento en los últimos
 * `DIAS_SIN_CONTROL` días (o sin ninguno).
 */
export function listControlesPendientes(
  db: ReadDb,
  userId: string,
  predioId: string,
  now: Date,
): Promise<ControlPendiente[]> {
  const limite = new Date(now.getTime() - DIAS_SIN_CONTROL * 24 * 3600_000).toISOString();
  return db.getAllAsync<ControlPendiente>(
    `SELECT t.id AS tratamiento_id, COALESCE(t.nombre_comercial_snap, t.producto, 'Tratamiento') AS producto, t.estado,
            (SELECT max(o.fecha_observacion) FROM observaciones o
              WHERE o.tratamiento_id = t.id AND o.tipo_registro = 'seguimiento_tratamiento') AS ultimo_control
     FROM tratamientos t
     WHERE t.predio_id = ? AND t.estado IN ('prescrito', 'aplicado') AND ${predioAccesible('t.predio_id')}
       AND NOT EXISTS (
         SELECT 1 FROM observaciones o
         WHERE o.tratamiento_id = t.id AND o.tipo_registro = 'seguimiento_tratamiento'
           AND o.fecha_observacion >= ?)
     ORDER BY t.fecha_prescripcion;`,
    predioId,
    userId,
    limite,
  );
}

export async function getAccionesPendientes(
  db: ReadDb,
  userId: string,
  predioId: string,
  now: Date,
): Promise<AccionesPendientes> {
  const controles = await listControlesPendientes(db, userId, predioId, now);
  const fila = await db.getFirstAsync<{ n: number }>(
    `SELECT count(*) AS n FROM observaciones
     WHERE predio_id = ? AND estado_revision = 'requiere_antecedentes';`,
    predioId,
  );
  return {
    controles,
    requiereAntecedentes: fila?.n ?? 0,
    colaSinSincronizar: await countPendientes(db),
  };
}

export async function getResumenPredio(db: ReadDb, userId: string, predioId: string): Promise<ResumenPredio> {
  const subparcelas = await listSubparcelasConEstado(db, userId, predioId);
  const porEstado: Record<TipoEstado, number> = { sin_datos: 0, sin_clasificar: 0, sin_signos: 0, con_signos: 0 };
  let areaHa = 0;
  for (const s of subparcelas) {
    porEstado[s.estado.tipo] += 1;
    areaHa += s.area_hectareas;
  }
  return { subparcelas: subparcelas.length, areaHa, porEstado };
}

export interface ConteosBandeja {
  pendientes: number;
  requiereAntecedentes: number;
  predios: number;
}

/** Resumen de la bandeja del agrónomo (en lugar de las acciones del agricultor). */
export async function getConteosBandeja(db: ReadDb, userId: string): Promise<ConteosBandeja> {
  const bandeja = await listBandejaRevision(db, userId);
  return {
    pendientes: bandeja.filter((o) => o.estado_revision === 'pendiente_revision').length,
    requiereAntecedentes: bandeja.filter((o) => o.estado_revision === 'requiere_antecedentes').length,
    predios: new Set(bandeja.map((o) => o.predio_id)).size,
  };
}
