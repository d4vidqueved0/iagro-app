/**
 * Avisos LOCALES de la revisión profesional (QA 2026-12), revisados al terminar cada
 * sincronización (cada 2 min con la app abierta; CLAUDE.md §2: sin push ni segundo plano):
 *
 * - Agrónomo: observaciones `pendiente_revision` de sus predios asignados (nuevas, o que el
 *   agricultor actualizó tras pedir antecedentes: la clave incluye `updated_at`).
 * - Agricultor: dictamen recibido en sus observaciones (clave con estado y fecha de revisión).
 *
 * La primera revisión en el teléfono solo registra lo existente. Al tocar el aviso se abre la
 * observación (`data.observacionId`; ver `useAvisosLocales`).
 */
import * as Notifications from 'expo-notifications';

import { avisarNovedades, type Canal, type DbAvisos, type Notif } from '@/services/avisosLocales';
import type { EstadoDictamen } from '@/types/fase8';

export const TIPO_AVISO_REVISION = 'revision';
const CLAVE_POR_REVISAR = 'avisos.revision_por_revisar';
const CLAVE_DICTAMENES = 'avisos.revision_dictamenes';

const CANAL: Canal = {
  id: 'revision',
  nombre: 'Observaciones y dictámenes',
  descripcion: 'Observaciones por revisar y dictámenes de tu agrónomo.',
};

interface PorRevisar {
  id: string;
  updated_at: string | null;
  predio_nombre: string;
}

interface Dictamen {
  id: string;
  estado_revision: EstadoDictamen;
  fecha_revision: string;
  comentario_agronomo: string | null;
  predio_nombre: string;
}

const datos = (observacionId?: string): Record<string, string> =>
  observacionId === undefined ? { tipo: TIPO_AVISO_REVISION } : { tipo: TIPO_AVISO_REVISION, observacionId };

export function contenidoPorRevisar(
  nuevas: readonly PorRevisar[],
  vistas: ReadonlySet<string>,
): Notifications.NotificationContentInput[] {
  const [una] = nuevas;
  if (nuevas.length === 1 && una !== undefined) {
    const yaVista = [...vistas].some((c) => c.startsWith(`${una.id}:`));
    return [
      yaVista
        ? { title: `${una.predio_nombre}: el agricultor actualizó la observación`, body: 'Revísala y emite tu dictamen.', data: datos(una.id) }
        : { title: `Nueva observación en ${una.predio_nombre}`, body: 'Pendiente de tu dictamen.', data: datos(una.id) },
    ];
  }
  return [{ title: `${nuevas.length} observaciones por revisar`, body: 'Ábrelas en Gestión → Bandeja.', data: datos() }];
}

const TITULO_DICTAMEN: Record<EstadoDictamen, string> = {
  aceptada: 'Observación aceptada',
  requiere_antecedentes: 'Tu agrónomo pide más antecedentes',
  rechazada: 'Observación rechazada',
};

export function contenidoDictamen(d: Dictamen): Notifications.NotificationContentInput {
  const comentario = d.comentario_agronomo?.trim() ?? '';
  return {
    title: `${TITULO_DICTAMEN[d.estado_revision]} · ${d.predio_nombre}`,
    body: comentario === '' ? 'Toca para ver el dictamen.' : comentario.length > 100 ? `${comentario.slice(0, 99)}…` : comentario,
    data: datos(d.id),
  };
}

/** Agrónomo: avisa las observaciones por revisar nuevas o actualizadas. Devuelve cuántas. */
export async function revisarObservacionesPorRevisar(db: DbAvisos, userId: string, n: Notif = Notifications): Promise<number> {
  const filas = await db.getAllAsync<PorRevisar>(
    `SELECT o.id, o.updated_at, p.nombre AS predio_nombre
     FROM observaciones o
     JOIN predios p ON p.id = o.predio_id
     JOIN predios_accesibles a ON a.predio_id = o.predio_id AND a.usuario_id = ? AND a.rol = 'agronomo'
     WHERE o.estado_revision = 'pendiente_revision'
     ORDER BY o.fecha_observacion;`,
    userId,
  );
  return avisarNovedades(db, CLAVE_POR_REVISAR, filas, (f) => `${f.id}:${f.updated_at ?? ''}`, contenidoPorRevisar, n, CANAL);
}

/** Agricultor: avisa los dictámenes nuevos sobre sus observaciones. Devuelve cuántos. */
export async function revisarDictamenesRecibidos(db: DbAvisos, userId: string, n: Notif = Notifications): Promise<number> {
  const filas = await db.getAllAsync<Dictamen>(
    `SELECT o.id, o.estado_revision, o.fecha_revision, o.comentario_agronomo, p.nombre AS predio_nombre
     FROM observaciones o JOIN predios p ON p.id = o.predio_id
     WHERE p.user_id = ? AND o.fecha_revision IS NOT NULL
       AND o.estado_revision IN ('aceptada', 'requiere_antecedentes', 'rechazada')
     ORDER BY o.fecha_revision;`,
    userId,
  );
  return avisarNovedades(
    db,
    CLAVE_DICTAMENES,
    filas,
    (f) => `${f.id}:${f.estado_revision}:${f.fecha_revision}`,
    (nuevas) => nuevas.map(contenidoDictamen),
    n,
    CANAL,
  );
}

/** Observaciones por revisar del agrónomo (contador de la pestaña Gestión). */
export async function contarPorRevisar(db: Pick<DbAvisos, 'getFirstAsync'>, userId: string): Promise<number> {
  const r = await db.getFirstAsync<{ n: number }>(
    `SELECT count(*) AS n FROM observaciones o
     JOIN predios_accesibles a ON a.predio_id = o.predio_id AND a.usuario_id = ? AND a.rol = 'agronomo'
     WHERE o.estado_revision = 'pendiente_revision';`,
    userId,
  );
  return r?.n ?? 0;
}
