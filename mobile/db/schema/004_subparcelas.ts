/**
 * Migración local 4 (Fase 7): subparcelas, vínculo observación → subparcela y nueva entidad
 * en la cola de sincronización. Espejo de supabase/migrations/20261122000001_subparcelas.sql.
 *
 * Adaptaciones a SQLite:
 * - `geometry(Polygon, 4326)` → `geometria_geojson` (TEXT, GeoJSON `Polygon` en WGS84) más el
 *   área precalculada con @turf/area.
 * - `ALTER TABLE ... ADD COLUMN` no admite FK compuestas: `observaciones.subparcela_id` usa una
 *   FK simple; que la subparcela sea del mismo predio lo exigen el repositorio y la FK
 *   compuesta remota.
 * - El CHECK de entidades de `sync_queue` no se puede modificar: la tabla se reconstruye
 *   conservando sus filas. Ninguna FK apunta a `sync_queue`.
 */

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

export const MIGRATION_004_SQL = `
CREATE TABLE subparcelas (
  id                TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id         TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  nombre            TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  variedad_trigo    TEXT CHECK (variedad_trigo IS NULL OR length(variedad_trigo) <= 120),
  area_hectareas    REAL NOT NULL CHECK (area_hectareas > 0),
  geometria_geojson TEXT NOT NULL CHECK (
    json_valid(geometria_geojson) AND json_extract(geometria_geojson, '$.type') = 'Polygon'
  ),
  created_at        TEXT NOT NULL DEFAULT ${NOW},
  updated_at        TEXT NOT NULL DEFAULT ${NOW},
  sync_status       TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  synced_at         TEXT,
  UNIQUE (id, predio_id)
);
CREATE INDEX subparcelas_predio_id_idx ON subparcelas (predio_id);

ALTER TABLE observaciones ADD COLUMN subparcela_id TEXT REFERENCES subparcelas (id) ON DELETE SET NULL;
CREATE INDEX observaciones_subparcela_id_idx ON observaciones (subparcela_id);

CREATE TABLE sync_queue_v4 (
  id              TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  entidad         TEXT NOT NULL CHECK (entidad IN (
    'predios', 'subparcelas', 'siembras', 'observaciones', 'fotografias', 'predicciones_ia', 'tratamientos'
  )),
  entidad_id      TEXT NOT NULL CHECK (length(entidad_id) = 36),
  operacion       TEXT NOT NULL CHECK (operacion IN ('upsert', 'delete')),
  payload         TEXT NOT NULL CHECK (json_valid(payload)),
  intentos        INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  ultimo_error    TEXT,
  estado          TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_proceso', 'error')),
  created_at      TEXT NOT NULL DEFAULT ${NOW},
  revision        INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  proximo_intento TEXT,
  bloqueada_por   TEXT,
  UNIQUE (entidad, entidad_id, operacion)
);
INSERT INTO sync_queue_v4 (
  id, entidad, entidad_id, operacion, payload, intentos, ultimo_error, estado, created_at,
  revision, proximo_intento, bloqueada_por
)
SELECT
  id, entidad, entidad_id, operacion, payload, intentos, ultimo_error, estado, created_at,
  revision, proximo_intento, bloqueada_por
FROM sync_queue;
DROP TABLE sync_queue;
ALTER TABLE sync_queue_v4 RENAME TO sync_queue;
CREATE INDEX sync_queue_estado_idx ON sync_queue (estado, created_at);
CREATE INDEX sync_queue_proximo_idx ON sync_queue (estado, proximo_intento);
`;
