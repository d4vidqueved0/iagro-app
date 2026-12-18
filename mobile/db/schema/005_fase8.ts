/**
 * Migración local 5 (Fase 8): roles, dictamen profesional, catálogo SAG y prescripciones.
 * Espejo de supabase/migrations/20261123000001…05_*.sql.
 *
 * - `predios_accesibles` (vista): dueño o profesional activo y aceptado; filtra las lecturas.
 * - `perfiles` y `predio_profesionales`: réplicas de solo lectura (las invitaciones son RPC en
 *   línea); sin `sync_status`, con `descargado_at`.
 * - `catalogo_plaguicidas_sag`: réplica de solo lectura (arreglos como JSON). No tiene FK desde
 *   `tratamientos` porque la descarga la reemplaza completa.
 * - `observaciones`: columnas de revisión y `updated_at`. `ADD COLUMN` no admite defaults no
 *   constantes, así que `updated_at` se completa con `created_at`.
 * - `tratamientos`: se reconstruye (en SQLite no se puede quitar `NOT NULL` de
 *   `fecha_aplicacion`). Las filas previas quedan como `historico`, igual que en el servidor.
 *   Ninguna FK apunta a `tratamientos`.
 * - `sync_queue`: se reconstruye para admitir `dictamenes`, `prescripciones` y `aplicaciones`.
 */

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

export const MIGRATION_005_SQL = `
CREATE TABLE perfiles (
  usuario_id     TEXT PRIMARY KEY NOT NULL CHECK (length(usuario_id) = 36),
  rol            TEXT NOT NULL DEFAULT 'agricultor' CHECK (rol IN ('agricultor', 'agronomo')),
  nombre_visible TEXT,
  updated_at     TEXT,
  descargado_at  TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE predio_profesionales (
  id             TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id      TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  usuario_id     TEXT NOT NULL CHECK (length(usuario_id) = 36),
  rol_en_predio  TEXT NOT NULL CHECK (rol_en_predio IN ('agronomo', 'tecnico')),
  activo         INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  invitado_por   TEXT,
  invitado_at    TEXT,
  aceptado_at    TEXT,
  desactivado_at TEXT,
  nombre_visible TEXT,
  updated_at     TEXT NOT NULL,
  descargado_at  TEXT NOT NULL DEFAULT ${NOW},
  UNIQUE (predio_id, usuario_id)
);
CREATE INDEX predio_profesionales_usuario_idx ON predio_profesionales (usuario_id, activo);

-- Predios que el usuario puede LEER: los propios y los asignados (activo y aceptado). Las
-- escrituras del agricultor siguen exigiendo ser dueño (predios.user_id).
CREATE VIEW predios_accesibles AS
  SELECT id AS predio_id, user_id AS usuario_id, 'dueno' AS rol FROM predios
  UNION ALL
  SELECT predio_id, usuario_id, rol_en_predio AS rol FROM predio_profesionales
  WHERE activo = 1 AND aceptado_at IS NOT NULL;

CREATE TABLE catalogo_plaguicidas_sag (
  id                         TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  numero_registro_sag        TEXT NOT NULL UNIQUE,
  nombre_comercial           TEXT NOT NULL,
  ingrediente_activo         TEXT NOT NULL,
  cultivo_autorizado         TEXT NOT NULL CHECK (
    json_valid(cultivo_autorizado) AND json_type(cultivo_autorizado) = 'array'
  ),
  plaga_objetivo             TEXT NOT NULL CHECK (
    json_valid(plaga_objetivo) AND json_type(plaga_objetivo) = 'array'
  ),
  dosis_etiqueta             TEXT NOT NULL,
  periodo_carencia_dias      INTEGER NOT NULL CHECK (periodo_carencia_dias BETWEEN 0 AND 365),
  tiempo_reingreso_horas     INTEGER NOT NULL CHECK (tiempo_reingreso_horas BETWEEN 0 AND 720),
  estado_vigencia            TEXT NOT NULL CHECK (estado_vigencia IN ('vigente', 'suspendido', 'cancelado')),
  fecha_actualizacion_fuente TEXT NOT NULL CHECK (date(fecha_actualizacion_fuente) IS NOT NULL),
  url_etiqueta_oficial       TEXT NOT NULL CHECK (url_etiqueta_oficial LIKE 'https://%'),
  updated_at                 TEXT,
  descargado_at              TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX catalogo_sag_vigencia_idx ON catalogo_plaguicidas_sag (estado_vigencia);

ALTER TABLE observaciones ADD COLUMN estado_revision TEXT NOT NULL DEFAULT 'pendiente_revision'
  CHECK (estado_revision IN ('pendiente_revision', 'requiere_antecedentes', 'aceptada', 'rechazada'));
ALTER TABLE observaciones ADD COLUMN comentario_agronomo TEXT
  CHECK (comentario_agronomo IS NULL OR length(comentario_agronomo) <= 2000);
ALTER TABLE observaciones ADD COLUMN revisado_por TEXT;
ALTER TABLE observaciones ADD COLUMN fecha_revision TEXT;
ALTER TABLE observaciones ADD COLUMN updated_at TEXT;
UPDATE observaciones SET updated_at = created_at WHERE updated_at IS NULL;
CREATE INDEX observaciones_estado_revision_idx ON observaciones (estado_revision);

CREATE TABLE tratamientos_v5 (
  id                          TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id                   TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  observacion_id              TEXT,
  producto                    TEXT NOT NULL,
  ingrediente_activo          TEXT,
  dosis                       TEXT,
  fecha_aplicacion            TEXT CHECK (fecha_aplicacion IS NULL OR date(fecha_aplicacion) IS NOT NULL),
  notas                       TEXT,
  created_at                  TEXT NOT NULL DEFAULT ${NOW},
  sync_status                 TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  synced_at                   TEXT,
  estado                      TEXT NOT NULL DEFAULT 'historico'
    CHECK (estado IN ('historico', 'prescrito', 'aplicado', 'anulado')),
  agronomo_id                 TEXT,
  plaguicida_sag_id           TEXT,
  fecha_prescripcion          TEXT,
  dosis_prescrita             TEXT,
  numero_registro_sag_snap    TEXT,
  nombre_comercial_snap       TEXT,
  dosis_etiqueta_snap         TEXT,
  periodo_carencia_dias_snap  INTEGER,
  tiempo_reingreso_horas_snap INTEGER,
  aplicado_por                TEXT,
  motivo_anulacion            TEXT,
  fecha_fin_carencia          TEXT,
  updated_at                  TEXT,
  FOREIGN KEY (observacion_id, predio_id) REFERENCES observaciones (id, predio_id),
  CHECK (estado <> 'aplicado' OR fecha_aplicacion IS NOT NULL)
);
INSERT INTO tratamientos_v5 (
  id, predio_id, observacion_id, producto, ingrediente_activo, dosis, fecha_aplicacion, notas,
  created_at, sync_status, synced_at, estado, updated_at
)
SELECT
  id, predio_id, observacion_id, producto, ingrediente_activo, dosis, fecha_aplicacion, notas,
  created_at, sync_status, synced_at, 'historico', created_at
FROM tratamientos;
DROP TABLE tratamientos;
ALTER TABLE tratamientos_v5 RENAME TO tratamientos;
CREATE INDEX tratamientos_predio_id_idx ON tratamientos (predio_id);
CREATE INDEX tratamientos_observacion_id_idx ON tratamientos (observacion_id);
CREATE INDEX tratamientos_estado_idx ON tratamientos (estado);

CREATE TABLE sync_queue_v5 (
  id              TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  entidad         TEXT NOT NULL CHECK (entidad IN (
    'predios', 'subparcelas', 'siembras', 'observaciones', 'fotografias', 'predicciones_ia',
    'tratamientos', 'dictamenes', 'prescripciones', 'aplicaciones'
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
INSERT INTO sync_queue_v5 (
  id, entidad, entidad_id, operacion, payload, intentos, ultimo_error, estado, created_at,
  revision, proximo_intento, bloqueada_por
)
SELECT
  id, entidad, entidad_id, operacion, payload, intentos, ultimo_error, estado, created_at,
  revision, proximo_intento, bloqueada_por
FROM sync_queue;
DROP TABLE sync_queue;
ALTER TABLE sync_queue_v5 RENAME TO sync_queue;
CREATE INDEX sync_queue_estado_idx ON sync_queue (estado, created_at);
CREATE INDEX sync_queue_proximo_idx ON sync_queue (estado, proximo_intento);
`;
