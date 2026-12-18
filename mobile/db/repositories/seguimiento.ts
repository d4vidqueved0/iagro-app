/**
 * Seguimiento temporal de tratamientos (Bloque 3, SPEC R10): validación de controles y lectura
 * de la línea de tiempo (diagnóstico inicial → prescripción → aplicación → controles).
 * Lectura por predio accesible: la ven el dueño y los profesionales asignados.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { predioAccesible } from '@/db/repositories/acceso';
import type { TxDatabase } from '@/db/transaction';
import type { FotografiaLocal, ObservacionLocal, TratamientoLocal } from '@/types/local';

type ReadDb = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync'>;

export const ESTADOS_SEGUIBLES = ['prescrito', 'aplicado'] as const;

/** `true` si el tratamiento admite controles nuevos (prescripción aprobada y no anulada). */
export function admiteControles(t: Pick<TratamientoLocal, 'estado'>): boolean {
  return (ESTADOS_SEGUIBLES as readonly string[]).includes(t.estado);
}

/**
 * Exige que el tratamiento sea del predio y esté `prescrito` o `aplicado`. Da un mensaje claro
 * antes de que lo rechacen el trigger local o el de Supabase.
 */
export async function verificarTratamientoSeguible(
  db: Pick<TxDatabase, 'getFirstAsync'>,
  tratamientoId: string,
  predioId: string,
): Promise<void> {
  const t = await db.getFirstAsync<{ estado: string }>(
    'SELECT estado FROM tratamientos WHERE id = ? AND predio_id = ?;',
    tratamientoId,
    predioId,
  );
  if (t === null || !admiteControles({ estado: t.estado as TratamientoLocal['estado'] })) {
    throw new Error('Solo se registran controles de tratamientos prescritos o aplicados de este predio.');
  }
}

export interface LineaDeTiempo {
  tratamiento: TratamientoLocal;
  /** Observación que originó el tratamiento (diagnóstico inicial), si sigue existiendo. */
  origen: ObservacionLocal | null;
  /** Controles posteriores, del más antiguo al más reciente. */
  controles: ObservacionLocal[];
  /** Todas las fotos de cada observación (origen y controles), por id, de la más antigua a la más reciente. */
  fotos: Record<string, FotografiaLocal[]>;
}

export async function getLineaDeTiempo(
  db: ReadDb,
  userId: string,
  tratamientoId: string,
): Promise<LineaDeTiempo | null> {
  const tratamiento = await db.getFirstAsync<TratamientoLocal>(
    `SELECT t.* FROM tratamientos t WHERE t.id = ? AND ${predioAccesible('t.predio_id')};`,
    tratamientoId,
    userId,
  );
  if (tratamiento === null) return null;
  const origen =
    tratamiento.observacion_id === null
      ? null
      : await db.getFirstAsync<ObservacionLocal>('SELECT * FROM observaciones WHERE id = ?;', tratamiento.observacion_id);
  const controles = await db.getAllAsync<ObservacionLocal>(
    `SELECT * FROM observaciones
     WHERE tratamiento_id = ? AND tipo_registro = 'seguimiento_tratamiento'
     ORDER BY fecha_observacion, created_at;`,
    tratamientoId,
  );
  const ids = [...(origen !== null ? [origen.id] : []), ...controles.map((c) => c.id)];
  const fotos: Record<string, FotografiaLocal[]> = {};
  if (ids.length > 0) {
    const filas = await db.getAllAsync<FotografiaLocal>(
      `SELECT * FROM fotografias WHERE observacion_id IN (${ids.map(() => '?').join(', ')})
       ORDER BY created_at;`,
      ...ids,
    );
    for (const f of filas) (fotos[f.observacion_id] ??= []).push(f);
  }
  return { tratamiento, origen, controles, fotos };
}
