/**
 * Lecturas de las pestañas (Bloque 1): historial de observaciones y tratamientos vigentes de
 * todos los predios accesibles (dueño o profesional asignado; vista `predios_accesibles`).
 * Solo lectura: no cambia consultas existentes ni la cola (CLAUDE.md §5.10).
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import type { ObservacionLocal, TratamientoLocal } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync'>;

/** Tope del historial: la pestaña muestra lo reciente; el detalle por predio muestra todo. */
export const LIMITE_HISTORIAL = 200;

export interface ObservacionConPredio extends ObservacionLocal {
  predio_nombre: string;
}

export interface TratamientoConPredio extends TratamientoLocal {
  predio_nombre: string;
}

/** Observaciones de todos los predios accesibles, de la más reciente a la más antigua. */
export function listObservacionesAccesibles(db: ReadDb, userId: string): Promise<ObservacionConPredio[]> {
  return db.getAllAsync<ObservacionConPredio>(
    `SELECT o.*, p.nombre AS predio_nombre FROM observaciones o
     JOIN predios p ON p.id = o.predio_id
     WHERE ${predioAccesible('o.predio_id')}
     ORDER BY o.fecha_observacion DESC LIMIT ${LIMITE_HISTORIAL};`,
    userId,
  );
}

export interface ObservacionHistorial extends ObservacionConPredio {
  subparcela_nombre: string | null;
  subparcela_area_hectareas: number | null;
  /** Clase de la última predicción de la IA (preliminar). */
  clase_ia: string | null;
}

/**
 * Mejoras V3: historial de la pestaña Observaciones con subparcela y clase IA, como la tarjeta de
 * la Bandeja. Consulta nueva (no cambia `listObservacionesAccesibles`, CLAUDE.md §5.10).
 */
export function listHistorialObservaciones(db: ReadDb, userId: string): Promise<ObservacionHistorial[]> {
  return db.getAllAsync<ObservacionHistorial>(
    `SELECT o.*, p.nombre AS predio_nombre,
       sp.nombre AS subparcela_nombre, sp.area_hectareas AS subparcela_area_hectareas,
       (SELECT pr.clase_predicha FROM predicciones_ia pr
        JOIN fotografias f ON f.id = pr.fotografia_id
        WHERE f.observacion_id = o.id
        ORDER BY pr.created_at DESC LIMIT 1) AS clase_ia
     FROM observaciones o
     JOIN predios p ON p.id = o.predio_id
     LEFT JOIN subparcelas sp ON sp.id = o.subparcela_id
     WHERE ${predioAccesible('o.predio_id')}
     ORDER BY o.fecha_observacion DESC LIMIT ${LIMITE_HISTORIAL};`,
    userId,
  );
}

/** Tratamientos vigentes (`prescrito` o `aplicado`) de los predios accesibles. */
export function listTratamientosVigentes(db: ReadDb, userId: string): Promise<TratamientoConPredio[]> {
  return db.getAllAsync<TratamientoConPredio>(
    `SELECT t.*, p.nombre AS predio_nombre FROM tratamientos t
     JOIN predios p ON p.id = t.predio_id
     WHERE t.estado IN ('prescrito', 'aplicado') AND ${predioAccesible('t.predio_id')}
     ORDER BY CASE t.estado WHEN 'prescrito' THEN 0 ELSE 1 END, t.fecha_prescripcion DESC;`,
    userId,
  );
}

/**
 * Todos los tratamientos de los predios accesibles (también anulados y registros previos), para
 * buscar y filtrar en Gestión. Primero lo que falta aplicar, luego lo más reciente.
 */
export function listTratamientosAccesibles(db: ReadDb, userId: string): Promise<TratamientoConPredio[]> {
  return db.getAllAsync<TratamientoConPredio>(
    `SELECT t.*, p.nombre AS predio_nombre FROM tratamientos t
     JOIN predios p ON p.id = t.predio_id
     WHERE ${predioAccesible('t.predio_id')}
     ORDER BY CASE t.estado WHEN 'prescrito' THEN 0 WHEN 'aplicado' THEN 1 ELSE 2 END,
              coalesce(t.fecha_prescripcion, t.created_at) DESC;`,
    userId,
  );
}
