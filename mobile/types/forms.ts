/** Entradas de formularios ya validadas (ver `services/validation.ts`). */
import type { EvolucionObservada } from '@/types/seguimiento';

export interface Coordenadas {
  lat: number;
  lng: number;
  /** Radio de precisión reportado por el GPS, en metros. */
  precision_m: number | null;
}

/**
 * Datos del predio. El límite (obligatorio) va aparte, como vértices del rectángulo: la ubicación
 * del predio ya no se ingresa, es el centroide del límite.
 */
export interface PredioInput {
  nombre: string;
  /** Superficie declarada (opcional): solo da el tamaño de la forma inicial del límite. */
  superficie_ha: number | null;
}

/** Foto ya comprimida, cifrada y guardada en almacenamiento privado. */
export interface FotoCifrada {
  id: string;
  /** Ruta relativa al directorio de documentos de la app. */
  localPath: string;
  /** SHA-256 hex del JPEG en claro (el binario que se subirá a Storage). */
  sha256: string;
}

/** Bloque 3: datos de un control posterior a un tratamiento prescrito o aplicado. */
export interface SeguimientoInput {
  tratamiento_id: string;
  evolucion: EvolucionObservada;
}

export interface ObservacionInput {
  subparcela_id: string | null;
  /**
   * Copia fija de la variedad de trigo. Con subparcela, la de la subparcela (si llega nula la deriva
   * el repositorio); sin subparcela es obligatoria (la elige el usuario).
   */
  variedad_trigo_snap: string | null;
  ubicacion: Coordenadas | null;
  notas: string | null;
  fotos: readonly FotoCifrada[];
  /** Presente solo en un control de tratamiento; sin él es la detección inicial. */
  seguimiento?: SeguimientoInput | null;
}

/** Campos editables de una observación ya registrada (la evidencia de campo no cambia). */
export interface ObservacionEdicion {
  subparcela_id: string | null;
  notas: string | null;
  /** Solo en un control: corrige la evolución observada. Se ignora en una detección inicial. */
  evolucion_observada?: EvolucionObservada | null;
}

/** Posición geográfica [longitud, latitud] (orden GeoJSON). */
export type PosicionGeo = readonly [lng: number, lat: number];

/** Subparcela validada: el polígono ya pasó `validarPoligono` y el área está calculada. */
export interface SubparcelaInput {
  nombre: string;
  /** Obligatoria (lista de variedades comerciales u «Otra variedad»). */
  variedad_trigo: string;
  /** Fecha de siembra `YYYY-MM-DD` (opcional). */
  fecha_siembra: string | null;
  /** Vértices del anillo exterior SIN repetir el primero al final. */
  vertices: readonly PosicionGeo[];
}

export type Validacion<T> =
  | { ok: true; value: T }
  | { ok: false; errores: Partial<Record<string, string>> };

export interface TratamientoInput {
  /** Observación del mismo predio que motivó el tratamiento (opcional). */
  observacion_id: string | null;
  producto: string;
  ingrediente_activo_snap: string | null;
  dosis: string | null;
  /** Fecha `YYYY-MM-DD`. */
  fecha_aplicacion: string;
  notas: string | null;
}
