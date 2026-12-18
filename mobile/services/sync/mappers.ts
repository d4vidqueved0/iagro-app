/**
 * Payload local (espejo SQLite) → fila `Insert` de Supabase.
 * - `lat`/`lng` → EWKT `SRID=4326;POINT(lng lat)` en `ubicacion` / `coordenadas`.
 * - `clima_snapshot` (texto JSON) → objeto JSONB.
 * Cualquier payload incompleto lanza `PayloadInvalidoError` (error permanente, no se reintenta).
 */
import { parsearGeometria, poligonoAEwkt } from '@/services/geo/poligono';
import type { Json, TablesInsert } from '@/types/supabase';
import type { EntidadSincronizable } from '@/types/local';

export class PayloadInvalidoError extends Error {
  constructor(entidad: string, detalle: string) {
    super(`Payload de ${entidad} inválido: ${detalle}`);
    this.name = 'PayloadInvalidoError';
  }
}

export type FilaRemota =
  | { tabla: 'predios'; fila: TablesInsert<'predios'> }
  | { tabla: 'subparcelas'; fila: TablesInsert<'subparcelas'> }
  | { tabla: 'observaciones'; fila: TablesInsert<'observaciones'> }
  | { tabla: 'fotografias'; fila: TablesInsert<'fotografias'> }
  | { tabla: 'tratamientos'; fila: TablesInsert<'tratamientos'> };

type Payload = Record<string, unknown>;

class Lector {
  constructor(
    private readonly entidad: string,
    private readonly p: Payload,
  ) {}

  texto(col: string): string {
    const v = this.p[col];
    if (typeof v !== 'string' || v === '') throw new PayloadInvalidoError(this.entidad, `falta ${col}`);
    return v;
  }

  textoONulo(col: string): string | null {
    const v = this.p[col];
    if (v === null || v === undefined) return null;
    if (typeof v !== 'string') throw new PayloadInvalidoError(this.entidad, `${col} no es texto`);
    return v;
  }

  numeroONulo(col: string): number | null {
    const v = this.p[col];
    if (v === null || v === undefined) return null;
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new PayloadInvalidoError(this.entidad, `${col} no es numérico`);
    }
    return v;
  }

  punto(): string | null {
    const lat = this.numeroONulo('lat');
    const lng = this.numeroONulo('lng');
    if (lat === null && lng === null) return null;
    if (lat === null || lng === null) throw new PayloadInvalidoError(this.entidad, 'coordenadas incompletas');
    return aEwkt(lat, lng);
  }

  numero(col: string): number {
    const v = this.numeroONulo(col);
    if (v === null) throw new PayloadInvalidoError(this.entidad, `falta ${col}`);
    return v;
  }

  /** GeoJSON `Polygon` local → EWKT para `geometry(Polygon, 4326)`. */
  poligono(col: string): string {
    try {
      return poligonoAEwkt(parsearGeometria(this.texto(col)));
    } catch (error) {
      if (error instanceof PayloadInvalidoError) throw error;
      throw new PayloadInvalidoError(this.entidad, `${col} no es un Polygon GeoJSON`);
    }
  }

  json(col: string): Json | null {
    const raw = this.textoONulo(col);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as Json;
    } catch {
      throw new PayloadInvalidoError(this.entidad, `${col} no es JSON`);
    }
  }
}

export function aEwkt(lat: number, lng: number): string {
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new PayloadInvalidoError('coordenadas', 'fuera de rango');
  }
  // PostGIS usa el orden (longitud latitud).
  return `SRID=4326;POINT(${lng} ${lat})`;
}

export function mapearPayload(entidad: EntidadSincronizable, payload: Payload): FilaRemota {
  const r = new Lector(entidad, payload);
  switch (entidad) {
    case 'predios':
      return {
        tabla: 'predios',
        fila: {
          id: r.texto('id'),
          user_id: r.texto('user_id'),
          nombre: r.texto('nombre'),
          superficie_ha: r.numeroONulo('superficie_ha'),
          // El servidor la recalcula como el centroide del límite.
          ubicacion: r.punto(),
          limite: r.poligono('limite_geojson'),
          created_at: r.texto('created_at'),
        },
      };
    case 'subparcelas':
      return {
        tabla: 'subparcelas',
        fila: {
          id: r.texto('id'),
          predio_id: r.texto('predio_id'),
          nombre: r.texto('nombre'),
          variedad_trigo: r.texto('variedad_trigo'),
          fecha_siembra: r.textoONulo('fecha_siembra'),
          area_hectareas: r.numero('area_hectareas'),
          geometria: r.poligono('geometria_geojson'),
          created_at: r.texto('created_at'),
        },
      };
    case 'observaciones':
      return {
        tabla: 'observaciones',
        fila: {
          id: r.texto('id'),
          predio_id: r.texto('predio_id'),
          subparcela_id: r.textoONulo('subparcela_id'),
          variedad_trigo_snap: r.texto('variedad_trigo_snap'),
          user_id: r.texto('user_id'),
          coordenadas: r.punto(),
          precision_gps_m: r.numeroONulo('precision_gps_m'),
          notas: r.textoONulo('notas'),
          clima_snapshot: r.json('clima_snapshot'),
          fecha_observacion: r.texto('fecha_observacion'),
          created_at: r.texto('created_at'),
          // Bloque 3: columnas del agricultor (no de revisión); la coherencia la exige Supabase.
          tratamiento_id: r.textoONulo('tratamiento_id'),
          tipo_registro: r.textoONulo('tipo_registro') ?? 'deteccion_inicial',
          evolucion_observada: r.textoONulo('evolucion_observada'),
          // Base de la edición, no un valor a guardar: el trigger `proteger_revision_observacion`
          // la usa para saber si la edición respondía a «requiere antecedentes» y luego restaura la
          // revisión desde OLD (migración 20261209000001). El resto de la revisión nunca viaja.
          estado_revision: r.textoONulo('estado_revision') ?? 'pendiente_revision',
        },
      };
    case 'fotografias':
      return {
        tabla: 'fotografias',
        fila: {
          id: r.texto('id'),
          observacion_id: r.texto('observacion_id'),
          storage_path: r.texto('storage_path'),
          sha256_hash: r.texto('sha256_hash'),
          created_at: r.texto('created_at'),
        },
      };
    case 'tratamientos':
      return {
        tabla: 'tratamientos',
        fila: {
          id: r.texto('id'),
          predio_id: r.texto('predio_id'),
          observacion_id: r.textoONulo('observacion_id'),
          subparcela_id: r.textoONulo('subparcela_id'),
          // El agricultor solo sube registros `historico` (RLS), que exigen producto.
          producto: r.texto('producto'),
          ingrediente_activo_snap: r.textoONulo('ingrediente_activo_snap'),
          dosis: r.textoONulo('dosis'),
          fecha_aplicacion: r.texto('fecha_aplicacion'),
          notas: r.textoONulo('notas'),
          created_at: r.texto('created_at'),
        },
      };
    case 'predicciones_ia':
      // Solo el backend (FastAPI) escribe predicciones; el cliente no tiene permiso.
      throw new PayloadInvalidoError(entidad, 'las predicciones solo las registra el servidor');
  }
}

/** Entidades padre que deben estar sincronizadas antes de enviar el registro. */
export function dependencias(entidad: EntidadSincronizable, payload: Payload): string[] {
  const ids = (cols: string[]): string[] =>
    cols.flatMap((c) => {
      const v = payload[c];
      return typeof v === 'string' && v !== '' ? [v] : [];
    });
  switch (entidad) {
    case 'predios':
      return [];
    case 'subparcelas':
      return ids(['predio_id']);
    case 'observaciones':
      // Un control espera a su tratamiento (p. ej. una prescripción aún en la cola).
      return ids(['predio_id', 'subparcela_id', 'tratamiento_id']);
    case 'fotografias':
      return ids(['observacion_id']);
    case 'tratamientos':
      return ids(['predio_id', 'observacion_id', 'subparcela_id']);
    case 'predicciones_ia':
      return ids(['fotografia_id']);
  }
}
