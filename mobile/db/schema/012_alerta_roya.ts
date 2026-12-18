/**
 * Migración local 12: alerta de roya amarilla a predios cercanos (espejo de
 * `supabase/migrations/20261211000001_alerta_roya_cercana.sql`).
 *
 * - `alertas_roya`: emisión (lado de origen). La crea el agrónomo offline (`pending`) y la
 *   descarga trae la versión confirmada (`predios_avisados`, `expira_at`).
 * - `alertas_roya_recibidas`: réplica de solo lectura del lado de destino, sin datos de origen.
 *   `notificada_at` es solo local (evita repetir la notificación).
 * - `sync_queue` se reconstruye para admitir `alertas_roya` y `anulaciones_alerta` en el CHECK
 *   (SQLite no altera un CHECK). Las entradas existentes se conservan.
 */
const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

const COLUMNAS_COLA = `id, entidad, entidad_id, operacion, payload, intentos, ultimo_error, estado, created_at,
  revision, proximo_intento, bloqueada_por`;

export const MIGRATION_012_SQL = `
CREATE TABLE alertas_roya (
  id               TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  observacion_id   TEXT NOT NULL REFERENCES observaciones (id) ON DELETE CASCADE,
  predio_id        TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  emisor_id        TEXT NOT NULL,
  radio_km         INTEGER NOT NULL CHECK (radio_km BETWEEN 1 AND 20),
  predios_avisados INTEGER CHECK (predios_avisados IS NULL OR predios_avisados >= 0),
  created_at       TEXT NOT NULL DEFAULT ${NOW},
  expira_at        TEXT,
  anulada_at       TEXT,
  updated_at       TEXT NOT NULL DEFAULT ${NOW},
  sync_status      TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  synced_at        TEXT
);
CREATE INDEX alertas_roya_observacion_idx ON alertas_roya (observacion_id);
CREATE INDEX alertas_roya_predio_idx ON alertas_roya (predio_id);

CREATE TABLE alertas_roya_recibidas (
  id                 TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id          TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  distancia_km_aprox INTEGER NOT NULL CHECK (distancia_km_aprox BETWEEN 1 AND 20),
  fecha_deteccion    TEXT NOT NULL,
  expira_at          TEXT NOT NULL,
  updated_at         TEXT NOT NULL DEFAULT ${NOW},
  notificada_at      TEXT
);
CREATE INDEX alertas_roya_recibidas_predio_idx ON alertas_roya_recibidas (predio_id);

CREATE TABLE sync_queue_v12 (
  id              TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  entidad         TEXT NOT NULL CHECK (entidad IN (
    'predios', 'subparcelas', 'observaciones', 'fotografias', 'predicciones_ia',
    'tratamientos', 'dictamenes', 'prescripciones', 'anulaciones', 'aplicaciones',
    'alertas_roya', 'anulaciones_alerta'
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
INSERT INTO sync_queue_v12 (${COLUMNAS_COLA}) SELECT ${COLUMNAS_COLA} FROM sync_queue;
DROP TABLE sync_queue;
ALTER TABLE sync_queue_v12 RENAME TO sync_queue;
CREATE INDEX sync_queue_estado_idx ON sync_queue (estado, created_at);
CREATE INDEX sync_queue_proximo_idx ON sync_queue (estado, proximo_intento);
`;
