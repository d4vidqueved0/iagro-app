/**
 * Alerta de roya amarilla a predios cercanos. El agrónomo asignado la emite sobre una observación
 * con dictamen `aceptada` y quien la recibe ve SOLO la distancia aproximada y las fechas (nunca
 * el predio, el dueño ni la ubicación de origen). Es orientativa: pide inspeccionar, no autoriza
 * tratamientos. Espejo de `supabase/migrations/20261211000001_alerta_roya_cercana.sql` y de
 * `backend/app/schemas/alerta_roya.py`.
 */

/** Radios que ofrece la app (km). El servidor acepta de 1 a 20. */
export const RADIOS_ALERTA_KM = [1, 2, 5, 10, 20] as const;
export type RadioAlertaKm = (typeof RADIOS_ALERTA_KM)[number];
export const RADIO_ALERTA_DEFECTO: RadioAlertaKm = 5;

/** Vigencia fijada por el servidor (`expira_at` = emisión + 14 días). */
export const VIGENCIA_ALERTA_DIAS = 14;

export const AVISO_ALERTA_CERCANA =
  'Un agrónomo confirmó roya amarilla en un predio cercano. Revisa tu cultivo. Es orientativa: no autoriza tratamientos.';

export const AVISO_ALERTA_CERCANA_BREVE = 'Alerta orientativa: no autoriza tratamientos.';

export function esRadioAlerta(v: unknown): v is RadioAlertaKm {
  return typeof v === 'number' && (RADIOS_ALERTA_KM as readonly number[]).includes(v);
}

/** Texto de la distancia sin precisión falsa: «~3 km» (el servidor redondea hacia arriba). */
export function textoDistancia(km: number): string {
  return `~${Math.max(1, Math.ceil(km))} km`;
}

/** Fila local `alertas_roya` (lado de origen: agrónomo emisor y dueño del predio). */
export interface AlertaRoyaEmitidaLocal {
  id: string;
  observacion_id: string;
  predio_id: string;
  emisor_id: string;
  radio_km: number;
  /** Nulo hasta que el servidor confirma la emisión (llega con la descarga). */
  predios_avisados: number | null;
  created_at: string;
  expira_at: string | null;
  /** Anulación local pendiente de envío (el servidor ya no entrega las anuladas). */
  anulada_at: string | null;
  updated_at: string;
  sync_status: 'pending' | 'synced' | 'error';
  synced_at: string | null;
}

/** Fila local `alertas_roya_recibidas` (lado de destino; solo lectura). */
export interface AlertaRoyaRecibidaLocal {
  id: string;
  predio_id: string;
  distancia_km_aprox: number;
  fecha_deteccion: string;
  expira_at: string;
  updated_at: string;
  /** Hora de la notificación local; nulo si aún no se avisó. */
  notificada_at: string | null;
}

/** Alerta recibida con el nombre del predio propio afectado (para la tarjeta de Inicio). */
export interface AlertaRoyaRecibidaVista extends AlertaRoyaRecibidaLocal {
  predio_nombre: string;
  /** Dueño del predio afectado (solo el dueño registra la inspección). */
  predio_user_id: string;
}

/** Payloads de la cola de subida. */
export interface PayloadAlertaRoya {
  id: string;
  observacion_id: string;
  radio_km: RadioAlertaKm;
}

export interface PayloadAnulacionAlerta {
  alerta_id: string;
}
