/**
 * Escrituras locales del perfil propio (IAgro). `perfiles` es una réplica de solo lectura de
 * `mi_perfil()`: estas funciones solo reflejan al instante lo que el servidor ya confirmó
 * (edición de contacto o solicitud de agrónomo); la siguiente descarga trae la fila completa.
 */
import type { TxDatabase } from '@/db/transaction';
import type { PerfilRemoto } from '@/services/sync/descarga';
import type { EstadoSolicitudAgronomo } from '@/types/fase8';

type WriteDb = Pick<TxDatabase, 'runAsync'>;

/** Guarda la fila completa de `mi_perfil()` que trae la descarga (UPSERT por `usuario_id`). */
export async function guardarPerfilDescargado(db: WriteDb, perfil: PerfilRemoto, ahora: string): Promise<void> {
  await db.runAsync(
    `INSERT INTO perfiles (usuario_id, rol, nombre_visible, telefono, estado_solicitud_agronomo,
       registro_profesional, motivo_rechazo_agronomo, solicitud_agronomo_at, updated_at, descargado_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (usuario_id) DO UPDATE SET rol = excluded.rol, nombre_visible = excluded.nombre_visible,
       telefono = excluded.telefono, estado_solicitud_agronomo = excluded.estado_solicitud_agronomo,
       registro_profesional = excluded.registro_profesional,
       motivo_rechazo_agronomo = excluded.motivo_rechazo_agronomo,
       solicitud_agronomo_at = excluded.solicitud_agronomo_at,
       updated_at = excluded.updated_at, descargado_at = excluded.descargado_at;`,
    perfil.usuario_id,
    perfil.rol,
    perfil.nombre_visible,
    perfil.telefono,
    perfil.estado_solicitud_agronomo,
    perfil.registro_profesional,
    perfil.motivo_rechazo_agronomo ?? null,
    perfil.solicitud_agronomo_at ?? null,
    perfil.updated_at,
    ahora,
  );
}

export interface CambiosPerfilLocal {
  nombre_visible?: string | null;
  telefono?: string | null;
  estado_solicitud_agronomo?: EstadoSolicitudAgronomo;
  registro_profesional?: string | null;
  motivo_rechazo_agronomo?: string | null;
}

const COLUMNAS: readonly (keyof CambiosPerfilLocal)[] = [
  'nombre_visible',
  'telefono',
  'estado_solicitud_agronomo',
  'registro_profesional',
  'motivo_rechazo_agronomo',
];

/** Actualiza la fila local del usuario. Sin fila (perfil aún no descargado) no hace nada. */
export async function actualizarPerfilLocal(db: WriteDb, userId: string, cambios: CambiosPerfilLocal): Promise<void> {
  const cols = COLUMNAS.filter((c) => cambios[c] !== undefined);
  if (cols.length === 0) return;
  // Los nombres de columna salen de la lista fija COLUMNAS, nunca del llamador.
  await db.runAsync(
    `UPDATE perfiles SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE usuario_id = ?;`,
    ...cols.map((c) => cambios[c] ?? null),
    userId,
  );
}
