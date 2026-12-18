/**
 * Migración local 1: esquema espejo de supabase/migrations/20261119000002_tablas.sql
 * más `sync_queue` y `app_meta`.
 *
 * Adaptaciones a SQLite:
 * - `geography(Point, 4326)` → columnas `lat`/`lng` (REAL).
 * - `jsonb` → TEXT validado con `json_valid`.
 * - Fechas en TEXT ISO-8601 (UTC).
 * - `ON DELETE SET NULL (col)` no existe en SQLite: las FK compuestas usan la acción por
 *   defecto; los borrados se gestionan explícitamente en la capa de sincronización.
 */

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";
const UUID_CHECK = (col: string): string => `CHECK (length(${col}) = 36)`;
const SYNC_COLUMNS = `
  sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  synced_at   TEXT`;

export const MIGRATION_001_SQL = `
CREATE TABLE predios (
  id            TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  user_id       TEXT NOT NULL ${UUID_CHECK('user_id')},
  nombre        TEXT NOT NULL CHECK (length(nombre) BETWEEN 1 AND 200),
  superficie_ha REAL CHECK (superficie_ha IS NULL OR superficie_ha > 0),
  lat           REAL CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  lng           REAL CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  created_at    TEXT NOT NULL DEFAULT ${NOW},
  updated_at    TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC_COLUMNS},
  CHECK ((lat IS NULL) = (lng IS NULL))
);
CREATE INDEX predios_user_id_idx ON predios (user_id);

CREATE TABLE siembras (
  id            TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  predio_id     TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  cultivo       TEXT NOT NULL DEFAULT 'trigo',
  variedad      TEXT,
  fecha_siembra TEXT CHECK (fecha_siembra IS NULL OR date(fecha_siembra) IS NOT NULL),
  created_at    TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC_COLUMNS},
  UNIQUE (id, predio_id)
);
CREATE INDEX siembras_predio_id_idx ON siembras (predio_id);

CREATE TABLE observaciones (
  id                TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  predio_id         TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  siembra_id        TEXT,
  user_id           TEXT NOT NULL ${UUID_CHECK('user_id')},
  lat               REAL CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  lng               REAL CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  precision_gps_m   REAL CHECK (precision_gps_m IS NULL OR precision_gps_m >= 0),
  notas             TEXT,
  clima_snapshot    TEXT CHECK (
    clima_snapshot IS NULL OR (json_valid(clima_snapshot) AND json_type(clima_snapshot) = 'object')
  ),
  fecha_observacion TEXT NOT NULL DEFAULT ${NOW},
  created_at        TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC_COLUMNS},
  UNIQUE (id, predio_id),
  CHECK ((lat IS NULL) = (lng IS NULL)),
  -- La siembra (si existe) debe pertenecer al mismo predio de la observación.
  FOREIGN KEY (siembra_id, predio_id) REFERENCES siembras (id, predio_id)
);
CREATE INDEX observaciones_predio_id_idx ON observaciones (predio_id);
CREATE INDEX observaciones_siembra_id_idx ON observaciones (siembra_id);

CREATE TABLE fotografias (
  id             TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  observacion_id TEXT NOT NULL REFERENCES observaciones (id) ON DELETE CASCADE,
  local_path     TEXT,
  storage_path   TEXT UNIQUE,
  sha256_hash    TEXT NOT NULL CHECK (
    length(sha256_hash) = 64 AND sha256_hash NOT GLOB '*[^0-9a-f]*'
  ),
  created_at     TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC_COLUMNS}
);
CREATE INDEX fotografias_observacion_id_idx ON fotografias (observacion_id);

-- Resultados ORIENTATIVOS; no constituyen diagnóstico agronómico.
CREATE TABLE predicciones_ia (
  id                  TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  fotografia_id       TEXT NOT NULL REFERENCES fotografias (id) ON DELETE CASCADE,
  clase_predicha      TEXT NOT NULL,
  confianza           REAL NOT NULL CHECK (confianza BETWEEN 0 AND 1),
  distribucion_clases TEXT NOT NULL CHECK (
    json_valid(distribucion_clases) AND json_type(distribucion_clases) = 'object'
  ),
  modelo_arquitectura TEXT NOT NULL DEFAULT 'EfficientNetB0',
  checkpoint_version  TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC_COLUMNS}
);
CREATE INDEX predicciones_ia_fotografia_id_idx ON predicciones_ia (fotografia_id);

CREATE TABLE tratamientos (
  id                 TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  predio_id          TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  observacion_id     TEXT,
  producto           TEXT NOT NULL,
  ingrediente_activo TEXT,
  dosis              TEXT,
  fecha_aplicacion   TEXT NOT NULL CHECK (date(fecha_aplicacion) IS NOT NULL),
  notas              TEXT,
  created_at         TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC_COLUMNS},
  FOREIGN KEY (observacion_id, predio_id) REFERENCES observaciones (id, predio_id)
);
CREATE INDEX tratamientos_predio_id_idx ON tratamientos (predio_id);
CREATE INDEX tratamientos_observacion_id_idx ON tratamientos (observacion_id);

-- Cola de operaciones pendientes de sincronizar (idempotente por entidad_id).
CREATE TABLE sync_queue (
  id           TEXT PRIMARY KEY NOT NULL ${UUID_CHECK('id')},
  entidad      TEXT NOT NULL CHECK (entidad IN (
    'predios', 'siembras', 'observaciones', 'fotografias', 'predicciones_ia', 'tratamientos'
  )),
  entidad_id   TEXT NOT NULL ${UUID_CHECK('entidad_id')},
  operacion    TEXT NOT NULL CHECK (operacion IN ('upsert', 'delete')),
  payload      TEXT NOT NULL CHECK (json_valid(payload)),
  intentos     INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  ultimo_error TEXT,
  estado       TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_proceso', 'error')),
  created_at   TEXT NOT NULL DEFAULT ${NOW},
  UNIQUE (entidad, entidad_id, operacion)
);
CREATE INDEX sync_queue_estado_idx ON sync_queue (estado, created_at);

CREATE TABLE app_meta (
  clave TEXT PRIMARY KEY NOT NULL,
  valor TEXT
);
`;
