/**
 * Migración local 9 (IAgro): rol `admin`, motivo de rechazo de la solicitud de agrónomo y fin del
 * rol `tecnico`. Espejo de supabase/migrations/20261126000001_admin_y_agronomo.sql.
 *
 * SQLite no permite cambiar un CHECK con `ALTER TABLE`, así que se reconstruyen las dos réplicas
 * (ambas de solo lectura, sin FK entrantes):
 * - `perfiles`: `rol IN ('agricultor', 'agronomo', 'admin')` y `motivo_rechazo_agronomo`.
 * - `predio_profesionales`: `rol_en_predio = 'agronomo'`; las filas `tecnico` pasan a `agronomo`.
 * La vista `predios_accesibles` lee `predio_profesionales`: se elimina antes y se recrea igual.
 */

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";

export const MIGRATION_009_SQL = `
DROP VIEW IF EXISTS predios_accesibles;

CREATE TABLE perfiles_v9 (
  usuario_id                TEXT PRIMARY KEY NOT NULL CHECK (length(usuario_id) = 36),
  rol                       TEXT NOT NULL DEFAULT 'agricultor'
                              CHECK (rol IN ('agricultor', 'agronomo', 'admin')),
  nombre_visible            TEXT,
  updated_at                TEXT,
  descargado_at             TEXT NOT NULL DEFAULT ${NOW},
  telefono                  TEXT,
  estado_solicitud_agronomo TEXT NOT NULL DEFAULT 'ninguna'
    CHECK (estado_solicitud_agronomo IN ('ninguna', 'pendiente', 'aprobada', 'rechazada')),
  registro_profesional      TEXT,
  motivo_rechazo_agronomo   TEXT
);
INSERT INTO perfiles_v9 (
  usuario_id, rol, nombre_visible, updated_at, descargado_at, telefono,
  estado_solicitud_agronomo, registro_profesional
)
SELECT
  usuario_id, rol, nombre_visible, updated_at, descargado_at, telefono,
  estado_solicitud_agronomo, registro_profesional
FROM perfiles;
DROP TABLE perfiles;
ALTER TABLE perfiles_v9 RENAME TO perfiles;

CREATE TABLE predio_profesionales_v9 (
  id             TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id      TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  usuario_id     TEXT NOT NULL CHECK (length(usuario_id) = 36),
  rol_en_predio  TEXT NOT NULL DEFAULT 'agronomo' CHECK (rol_en_predio = 'agronomo'),
  activo         INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  invitado_por   TEXT,
  invitado_at    TEXT,
  aceptado_at    TEXT,
  desactivado_at TEXT,
  nombre_visible TEXT,
  updated_at     TEXT NOT NULL,
  descargado_at  TEXT NOT NULL DEFAULT ${NOW},
  telefono       TEXT,
  UNIQUE (predio_id, usuario_id)
);
INSERT INTO predio_profesionales_v9 (
  id, predio_id, usuario_id, rol_en_predio, activo, invitado_por, invitado_at, aceptado_at,
  desactivado_at, nombre_visible, updated_at, descargado_at, telefono
)
SELECT
  id, predio_id, usuario_id, 'agronomo', activo, invitado_por, invitado_at, aceptado_at,
  desactivado_at, nombre_visible, updated_at, descargado_at, telefono
FROM predio_profesionales;
DROP TABLE predio_profesionales;
ALTER TABLE predio_profesionales_v9 RENAME TO predio_profesionales;
CREATE INDEX predio_profesionales_usuario_idx ON predio_profesionales (usuario_id, activo);

-- Igual que en la migración 5: dueño o profesional activo y aceptado.
CREATE VIEW predios_accesibles AS
  SELECT id AS predio_id, user_id AS usuario_id, 'dueno' AS rol FROM predios
  UNION ALL
  SELECT predio_id, usuario_id, rol_en_predio AS rol FROM predio_profesionales
  WHERE activo = 1 AND aceptado_at IS NOT NULL;
`;
