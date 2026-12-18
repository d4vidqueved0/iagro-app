/**
 * Tipos de las tablas locales (SQLite/SQLCipher), espejo de Supabase (SPEC.md §2).
 * Diferencias: `geography(Point)` → `lat`/`lng`; `jsonb` → texto JSON; fechas en ISO-8601;
 * columnas locales `sync_status` y `synced_at` para la cola offline.
 */
import type { PrescripcionTratamiento, RevisionObservacion } from '@/types/fase8';
import type { EvolucionObservada, TipoRegistro } from '@/types/seguimiento';

export type SyncStatus = 'pending' | 'synced' | 'error';

/** Texto visible de cada estado de sincronización (SyncBadge y StatusBadge). */
export const ETIQUETA_SYNC: Record<SyncStatus, string> = {
  pending: 'Pendiente de envío',
  synced: 'Sincronizado',
  error: 'No se pudo enviar',
};

export const ENTIDADES_SINCRONIZABLES = [
  'predios',
  'subparcelas',
  'observaciones',
  'fotografias',
  'predicciones_ia',
  'tratamientos',
] as const;

export type EntidadSincronizable = (typeof ENTIDADES_SINCRONIZABLES)[number];

/**
 * Entidades de la cola de subida. Las de la Fase 8 no son tablas: `dictamenes`, `prescripciones`,
 * `anulaciones`, `alertas_roya` y `anulaciones_alerta` van a FastAPI (agrónomo) y `aplicaciones`
 * a la RPC `registrar_aplicacion`.
 */
export const ENTIDADES_COLA_FASE8 = [
  'dictamenes',
  'prescripciones',
  'anulaciones',
  'aplicaciones',
  'alertas_roya',
  'anulaciones_alerta',
] as const;
export type EntidadFase8 = (typeof ENTIDADES_COLA_FASE8)[number];
export type EntidadCola = EntidadSincronizable | EntidadFase8;

interface SyncColumns {
  sync_status: SyncStatus;
  synced_at: string | null;
}

export interface PredioLocal extends SyncColumns {
  id: string;
  user_id: string;
  nombre: string;
  /** Superficie declarada (opcional): solo da el tamaño de la forma inicial del límite. */
  superficie_ha: number | null;
  /** Centroide del límite. */
  lat: number | null;
  lng: number | null;
  /**
   * GeoJSON `Polygon` del límite del predio (neutro, sin estado del cultivo). Obligatorio para
   * todo predio nuevo; `null` solo en filas anteriores a la migración local 13.
   */
  limite_geojson: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubparcelaLocal extends SyncColumns {
  id: string;
  predio_id: string;
  nombre: string;
  /** Obligatoria desde la migración 11; `'sin_especificar'` solo en filas migradas sin dato. */
  variedad_trigo: string;
  /** Fecha de siembra (ISO `YYYY-MM-DD`), opcional. Reemplaza a la antigua tabla `siembras`. */
  fecha_siembra: string | null;
  /** Precalculada en el cliente con @turf/area. */
  area_hectareas: number;
  /** GeoJSON `Polygon` serializado (WGS84, anillo cerrado, [lng, lat]). */
  geometria_geojson: string;
  created_at: string;
  updated_at: string;
}

export interface ObservacionLocal extends SyncColumns, RevisionObservacion {
  id: string;
  predio_id: string;
  subparcela_id: string | null;
  /** Copia fija de la variedad de trigo al capturar (de la subparcela o elegida a mano). */
  variedad_trigo_snap: string;
  user_id: string;
  lat: number | null;
  lng: number | null;
  precision_gps_m: number | null;
  notas: string | null;
  /** JSON serializado: {temperatura, humedad_relativa, precipitacion, fuente, timestamp_consulta}. */
  clima_snapshot: string | null;
  fecha_observacion: string;
  created_at: string;
  updated_at: string | null;
  /** Bloque 3: control posterior de un tratamiento prescrito/aplicado, o detección inicial. */
  tratamiento_id: string | null;
  tipo_registro: TipoRegistro;
  evolucion_observada: EvolucionObservada | null;
}

export interface FotografiaLocal extends SyncColumns {
  id: string;
  observacion_id: string;
  /** Ruta del archivo cifrado en almacenamiento privado (Fase 2). */
  local_path: string | null;
  /** Ruta en el bucket privado; nula hasta subir el binario. */
  storage_path: string | null;
  sha256_hash: string;
  created_at: string;
}

export interface PrediccionIaLocal extends SyncColumns {
  id: string;
  fotografia_id: string;
  clase_predicha: string;
  confianza: number;
  distribucion_clases: string;
  modelo_arquitectura: string;
  checkpoint_version: string;
  created_at: string;
}

export interface TratamientoLocal extends SyncColumns, PrescripcionTratamiento {
  id: string;
  predio_id: string;
  observacion_id: string | null;
  /** Subparcela tratada (copiada de la observación al prescribir). */
  subparcela_id: string | null;
  /** Solo en filas `historico`; en las prescripciones el nombre es `nombre_comercial_snap`. */
  producto: string | null;
  ingrediente_activo_snap: string | null;
  /** Solo en filas `historico`; en las prescripciones es `dosis_prescrita`. */
  dosis: string | null;
  /** Nula mientras el tratamiento esté `prescrito` (Fase 8). */
  fecha_aplicacion: string | null;
  notas: string | null;
  created_at: string;
  updated_at: string | null;
}

/** Fila de la vista `tratamientos_v` (migración 11). */
export interface TratamientoVista extends TratamientoLocal {
  producto_mostrado: string | null;
  subparcela_nombre: string | null;
  subparcela_area_hectareas: number | null;
}

export type SyncOperacion = 'upsert' | 'delete';
export type SyncEstado = 'pendiente' | 'en_proceso' | 'error';

export interface SyncQueueItem {
  id: string;
  entidad: EntidadCola;
  entidad_id: string;
  operacion: SyncOperacion;
  payload: string;
  intentos: number;
  ultimo_error: string | null;
  estado: SyncEstado;
  created_at: string;
  revision: number;
  proximo_intento: string | null;
  bloqueada_por: string | null;
}
