/**
 * Avisos LOCALES de invitaciones (QA 2026-12; CLAUDE.md §2: sin push remoto ni código en
 * segundo plano). Se revisan al terminar cada sincronización, con la app abierta:
 *
 * - Agrónomo: invitaciones pendientes (`mis_invitaciones`, en línea). Se guarda el número para el
 *   contador de Cuenta y se notifica una vez cada invitación nueva.
 * - Dueño: respuestas a sus invitaciones, que llegan con la réplica `predio_profesionales`
 *   (aceptó: `aceptado_at`; no aceptó: inactiva sin `aceptado_at`). La primera revisión solo
 *   registra lo que ya existía, sin avisar del pasado.
 *
 * Reutiliza el permiso de notificaciones que el usuario dio en la tarjeta de riesgo (aquí nunca
 * se pide). Sin permiso, el contador de Cuenta sigue funcionando.
 */
import * as Notifications from 'expo-notifications';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getMeta, setMeta } from '@/db/repositories/meta';
import { leerLista, notificar as notificarEnCanal, type Canal, type DbAvisos, type Notif } from '@/services/avisosLocales';
import { misInvitaciones, type InvitacionRecibida } from '@/services/profesionales';

export const CANAL_INVITACIONES = 'invitaciones';
export const CLAVE_INVITACIONES_PENDIENTES = 'avisos.invitaciones_pendientes';
const CLAVE_INVITACIONES_AVISADAS = 'avisos.invitaciones_avisadas';
const CLAVE_RESPUESTAS_AVISADAS = 'avisos.respuestas_avisadas';

const CANAL: Canal = {
  id: CANAL_INVITACIONES,
  nombre: 'Invitaciones de predios',
  descripcion: 'Invitaciones a un predio y respuestas de los agrónomos invitados.',
};

type Db = DbAvisos;
type ConsultaInvitaciones = typeof misInvitaciones;

const notificar = (n: Notif, avisos: Notifications.NotificationContentInput[]): Promise<number> =>
  notificarEnCanal(n, CANAL, avisos);

export function contenidoInvitaciones(nuevas: readonly InvitacionRecibida[]): Notifications.NotificationContentInput {
  const [una] = nuevas;
  if (nuevas.length === 1 && una !== undefined) {
    return {
      title: `Te invitaron al predio ${una.predio_nombre}`,
      body: `${una.dueno_nombre ?? 'El dueño'} te invitó como agrónomo. Responde en Cuenta → Invitaciones de predios.`,
      data: { tipo: CANAL_INVITACIONES },
    };
  }
  return {
    title: `Tienes ${nuevas.length} invitaciones nuevas`,
    body: 'Responde en Cuenta → Invitaciones de predios.',
    data: { tipo: CANAL_INVITACIONES },
  };
}

/**
 * Agrónomo: guarda cuántas invitaciones tiene pendientes y notifica las nuevas. Requiere
 * conexión; si la consulta falla no cambia nada. Devuelve cuántas notificó.
 */
export async function revisarInvitacionesRecibidas(
  db: Db,
  consultar: ConsultaInvitaciones = misInvitaciones,
  n: Notif = Notifications,
): Promise<number> {
  const r = await consultar();
  if (!r.ok) return 0;
  await setMeta(db, CLAVE_INVITACIONES_PENDIENTES, String(r.datos.length));
  const avisadas = new Set((await leerLista(db, CLAVE_INVITACIONES_AVISADAS)) ?? []);
  const nuevas = r.datos.filter((i) => !avisadas.has(i.asignacion_id));
  const enviadas = await notificar(n, nuevas.length > 0 ? [contenidoInvitaciones(nuevas)] : []);
  // Sin permiso no se marcan: se avisarán cuando lo haya. Solo se guardan las aún pendientes.
  const vigentes = r.datos.map((i) => i.asignacion_id).filter((id) => avisadas.has(id) || enviadas > 0);
  await setMeta(db, CLAVE_INVITACIONES_AVISADAS, JSON.stringify(vigentes));
  return enviadas > 0 ? nuevas.length : 0;
}

interface FilaRespuesta {
  id: string;
  predio_id: string;
  aceptado_at: string | null;
  activo: number;
  nombre_visible: string | null;
  predio_nombre: string;
}

const claveRespuesta = (f: Pick<FilaRespuesta, 'id' | 'aceptado_at'>): string =>
  `${f.id}:${f.aceptado_at !== null ? 'acepto' : 'no_acepto'}`;

export function contenidoRespuesta(f: FilaRespuesta): Notifications.NotificationContentInput {
  const quien = f.nombre_visible ?? 'El agrónomo';
  return f.aceptado_at !== null
    ? {
        title: `${quien} aceptó tu invitación`,
        body: `Ya puede revisar las observaciones del predio ${f.predio_nombre}.`,
        data: { tipo: CANAL_INVITACIONES, predioId: f.predio_id },
      }
    : {
        title: `${quien} no aceptó tu invitación`,
        body: `Predio ${f.predio_nombre}. Puedes invitar a otro agrónomo desde el predio.`,
        data: { tipo: CANAL_INVITACIONES, predioId: f.predio_id },
      };
}

/** Dueño: notifica las respuestas nuevas a sus invitaciones. Devuelve cuántas notificó. */
export async function revisarRespuestasInvitacion(db: Db, userId: string, n: Notif = Notifications): Promise<number> {
  // Respondidas: aceptadas y activas, o inactivas sin aceptar (rechazo). Una asignación aceptada
  // que luego se desactivó no se avisa.
  const filas = await db.getAllAsync<FilaRespuesta>(
    `SELECT pp.id, pp.predio_id, pp.aceptado_at, pp.activo, pp.nombre_visible, p.nombre AS predio_nombre
     FROM predio_profesionales pp JOIN predios p ON p.id = pp.predio_id
     WHERE p.user_id = ? AND ((pp.activo = 1 AND pp.aceptado_at IS NOT NULL) OR (pp.activo = 0 AND pp.aceptado_at IS NULL))
     ORDER BY pp.updated_at;`,
    userId,
  );
  const previas = await leerLista(db, CLAVE_RESPUESTAS_AVISADAS);
  if (previas === null) {
    // Primera revisión en este teléfono: lo existente no es novedad.
    await setMeta(db, CLAVE_RESPUESTAS_AVISADAS, JSON.stringify(filas.map(claveRespuesta)));
    return 0;
  }
  const vistas = new Set(previas);
  const nuevas = filas.filter((f) => !vistas.has(claveRespuesta(f)));
  const enviadas = await notificar(n, nuevas.map(contenidoRespuesta));
  if (enviadas > 0) {
    for (const f of nuevas) vistas.add(claveRespuesta(f));
    await setMeta(db, CLAVE_RESPUESTAS_AVISADAS, JSON.stringify([...vistas]));
  }
  return enviadas;
}

/**
 * El dueño retiró una invitación pendiente: queda inactiva sin aceptar, igual que un rechazo.
 * Se registra como vista para no avisarle «no aceptó» de algo que hizo él mismo.
 */
export async function marcarRetiroVisto(db: Db, asignacionId: string): Promise<void> {
  const previas = await leerLista(db, CLAVE_RESPUESTAS_AVISADAS);
  if (previas === null) return; // Aún sin revisión inicial: la primera ya no avisará.
  const clave = claveRespuesta({ id: asignacionId, aceptado_at: null });
  if (!previas.includes(clave)) await setMeta(db, CLAVE_RESPUESTAS_AVISADAS, JSON.stringify([...previas, clave]));
}

/** Invitaciones pendientes del agrónomo según la última revisión (0 si nunca se revisó). */
export async function invitacionesPendientes(db: Pick<SQLiteDatabase, 'getFirstAsync'>): Promise<number> {
  const v = Number.parseInt((await getMeta(db, CLAVE_INVITACIONES_PENDIENTES)) ?? '0', 10);
  return Number.isFinite(v) && v > 0 ? v : 0;
}
