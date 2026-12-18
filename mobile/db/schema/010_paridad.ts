/**
 * Migración local 10 (auditoría P1): paridad del esquema SQLite con Supabase.
 *
 * - `siembras.updated_at` (Supabase lo tiene desde 20261123000002). `ADD COLUMN` no admite un
 *   default no constante: se completa con `created_at` y los repositorios lo fijan al escribir.
 * - `perfiles.solicitud_agronomo_at` (lo entrega `mi_perfil`).
 * - `observaciones` se reconstruye con las FK del servidor. SQLite no tiene `ON DELETE SET NULL (col)`
 *   y en una FK compuesta `SET NULL` anularía también `predio_id` (NOT NULL), así que cada vínculo usa
 *   dos FK: una simple `ON DELETE SET NULL` (anula solo la columna) y una compuesta con `predio_id`
 *   (sin acción) que exige que la siembra o la subparcela sea del mismo predio; al final de la
 *   sentencia la compuesta se cumple porque la columna ya es NULL. Los vínculos que hoy apuntan a otro
 *   predio se anulan al copiar. Los 4 triggers de seguimiento (migración 6) se recrean iguales.
 * - `tratamientos` se reconstruye con los CHECK de la Fase 8 (idénticos a
 *   supabase/migrations/20261123000004_prescripcion_tratamientos.sql), la coherencia de
 *   `fecha_fin_carencia` (en Supabase es una columna generada: `fecha_aplicacion + carencia`) y la FK
 *   a `catalogo_plaguicidas_sag`, diferida hasta el COMMIT para que `reemplazarCatalogo` pueda
 *   reescribir el catálogo en una transacción. `fecha_fin_carencia` se recalcula al copiar. Las filas
 *   cuyo producto no está en el catálogo local (no deberían existir: el servidor y `prescribirLocal`
 *   lo exigen) se descartan con sus entradas de cola, y se olvidan los cursores de tratamientos para
 *   volver a descargarlas después del catálogo.
 *
 * `DROP TABLE observaciones` con las FK activas borraría en cascada las fotos: esta migración corre
 * con `foreign_keys = OFF` y verifica `PRAGMA foreign_key_check` antes de confirmar
 * (`sinClavesForaneas` en `db/migrations.ts`).
 */

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";
const SYNC = `
  sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  synced_at   TEXT`;

/** Fin de carencia esperado: nulo si falta la fecha de aplicación o la carencia (como en Postgres). */
const FIN_CARENCIA = `CASE WHEN fecha_aplicacion IS NULL OR periodo_carencia_dias_snap IS NULL THEN NULL
    ELSE date(fecha_aplicacion, '+' || periodo_carencia_dias_snap || ' days') END`;

const COLUMNAS_OBSERVACIONES = `id, predio_id, siembra_id, user_id, lat, lng, precision_gps_m, notas, clima_snapshot,
  fecha_observacion, created_at, sync_status, synced_at, subparcela_id, estado_revision, comentario_agronomo,
  revisado_por, fecha_revision, updated_at, tratamiento_id, tipo_registro, evolucion_observada`;

const COLUMNAS_TRATAMIENTOS = `id, predio_id, observacion_id, producto, ingrediente_activo, dosis, fecha_aplicacion,
  notas, created_at, sync_status, synced_at, estado, agronomo_id, plaguicida_sag_id, fecha_prescripcion,
  dosis_prescrita, numero_registro_sag_snap, nombre_comercial_snap, dosis_etiqueta_snap,
  periodo_carencia_dias_snap, tiempo_reingreso_horas_snap, aplicado_por, motivo_anulacion, updated_at`;

/** Tratamientos que apuntan a un producto que no está en la réplica local del catálogo. */
const HUERFANOS = `SELECT id FROM tratamientos t
  WHERE t.plaguicida_sag_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM catalogo_plaguicidas_sag c WHERE c.id = t.plaguicida_sag_id)`;

export const MIGRATION_010_SQL = `
ALTER TABLE siembras ADD COLUMN updated_at TEXT;
UPDATE siembras SET updated_at = created_at;

ALTER TABLE perfiles ADD COLUMN solicitud_agronomo_at TEXT;

CREATE TABLE observaciones_v10 (
  id                  TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id           TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  siembra_id          TEXT REFERENCES siembras (id) ON DELETE SET NULL,
  user_id             TEXT NOT NULL CHECK (length(user_id) = 36),
  lat                 REAL CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),
  lng                 REAL CHECK (lng IS NULL OR lng BETWEEN -180 AND 180),
  precision_gps_m     REAL CHECK (precision_gps_m IS NULL OR precision_gps_m >= 0),
  notas               TEXT,
  clima_snapshot      TEXT CHECK (
    clima_snapshot IS NULL OR (json_valid(clima_snapshot) AND json_type(clima_snapshot) = 'object')
  ),
  fecha_observacion   TEXT NOT NULL DEFAULT ${NOW},
  created_at          TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC},
  subparcela_id       TEXT REFERENCES subparcelas (id) ON DELETE SET NULL,
  estado_revision     TEXT NOT NULL DEFAULT 'pendiente_revision'
    CHECK (estado_revision IN ('pendiente_revision', 'requiere_antecedentes', 'aceptada', 'rechazada')),
  comentario_agronomo TEXT CHECK (comentario_agronomo IS NULL OR length(comentario_agronomo) <= 2000),
  revisado_por        TEXT,
  fecha_revision      TEXT,
  updated_at          TEXT,
  tratamiento_id      TEXT CHECK (tratamiento_id IS NULL OR length(tratamiento_id) = 36),
  tipo_registro       TEXT NOT NULL DEFAULT 'deteccion_inicial'
    CHECK (tipo_registro IN ('deteccion_inicial', 'seguimiento_tratamiento')),
  evolucion_observada TEXT CHECK (evolucion_observada IS NULL
    OR evolucion_observada IN ('en_mejoria', 'sin_cambios', 'empeorando', 'controlado')),
  UNIQUE (id, predio_id),
  CHECK ((lat IS NULL) = (lng IS NULL)),
  -- La siembra y la subparcela (si existen) deben ser del mismo predio de la observación.
  FOREIGN KEY (siembra_id, predio_id) REFERENCES siembras (id, predio_id),
  FOREIGN KEY (subparcela_id, predio_id) REFERENCES subparcelas (id, predio_id)
);
INSERT INTO observaciones_v10 (${COLUMNAS_OBSERVACIONES})
SELECT
  o.id, o.predio_id,
  CASE WHEN EXISTS (SELECT 1 FROM siembras s WHERE s.id = o.siembra_id AND s.predio_id = o.predio_id)
    THEN o.siembra_id END,
  o.user_id, o.lat, o.lng, o.precision_gps_m, o.notas, o.clima_snapshot, o.fecha_observacion, o.created_at,
  o.sync_status, o.synced_at,
  CASE WHEN EXISTS (SELECT 1 FROM subparcelas s WHERE s.id = o.subparcela_id AND s.predio_id = o.predio_id)
    THEN o.subparcela_id END,
  o.estado_revision, o.comentario_agronomo, o.revisado_por, o.fecha_revision, o.updated_at, o.tratamiento_id,
  o.tipo_registro, o.evolucion_observada
FROM observaciones o;

DELETE FROM sync_queue
WHERE entidad IN ('tratamientos', 'prescripciones', 'aplicaciones') AND entidad_id IN (${HUERFANOS});
DELETE FROM app_meta WHERE clave LIKE 'descarga:tratamientos:%' AND EXISTS (${HUERFANOS});

CREATE TABLE tratamientos_v10 (
  id                          TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id                   TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  observacion_id              TEXT,
  producto                    TEXT NOT NULL,
  ingrediente_activo          TEXT,
  dosis                       TEXT,
  fecha_aplicacion            TEXT CHECK (fecha_aplicacion IS NULL OR date(fecha_aplicacion) IS NOT NULL),
  notas                       TEXT,
  created_at                  TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC},
  estado                      TEXT NOT NULL DEFAULT 'historico'
    CHECK (estado IN ('historico', 'prescrito', 'aplicado', 'anulado')),
  agronomo_id                 TEXT,
  plaguicida_sag_id           TEXT REFERENCES catalogo_plaguicidas_sag (id) DEFERRABLE INITIALLY DEFERRED,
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
  CONSTRAINT tratamientos_historico_fechado CHECK (
    estado <> 'historico' OR fecha_aplicacion IS NOT NULL
  ),
  CONSTRAINT tratamientos_prescripcion_completa CHECK (
    estado = 'historico' OR (
      plaguicida_sag_id IS NOT NULL
      AND fecha_prescripcion IS NOT NULL
      AND dosis_prescrita IS NOT NULL
      AND numero_registro_sag_snap IS NOT NULL
      AND nombre_comercial_snap IS NOT NULL
      AND dosis_etiqueta_snap IS NOT NULL
      AND periodo_carencia_dias_snap IS NOT NULL
      AND tiempo_reingreso_horas_snap IS NOT NULL
    )
  ),
  CONSTRAINT tratamientos_aplicacion_coherente CHECK (
    (estado = 'aplicado' AND fecha_aplicacion IS NOT NULL)
    OR (estado IN ('prescrito', 'anulado') AND fecha_aplicacion IS NULL)
    OR estado = 'historico'
  ),
  CONSTRAINT tratamientos_anulacion_motivada CHECK (
    (estado = 'anulado') = (motivo_anulacion IS NOT NULL)
  ),
  -- Espejo de la columna generada de Supabase (fecha_aplicacion + periodo_carencia_dias_snap).
  CONSTRAINT tratamientos_fin_carencia_coherente CHECK (fecha_fin_carencia IS (${FIN_CARENCIA}))
);
INSERT INTO tratamientos_v10 (${COLUMNAS_TRATAMIENTOS}, fecha_fin_carencia)
SELECT ${COLUMNAS_TRATAMIENTOS}, ${FIN_CARENCIA}
FROM tratamientos
WHERE id NOT IN (${HUERFANOS});

DROP TABLE observaciones;
DROP TABLE tratamientos;
ALTER TABLE observaciones_v10 RENAME TO observaciones;
ALTER TABLE tratamientos_v10 RENAME TO tratamientos;

CREATE INDEX observaciones_predio_id_idx ON observaciones (predio_id);
CREATE INDEX observaciones_siembra_id_idx ON observaciones (siembra_id);
CREATE INDEX observaciones_subparcela_id_idx ON observaciones (subparcela_id);
CREATE INDEX observaciones_estado_revision_idx ON observaciones (estado_revision);
CREATE INDEX observaciones_tratamiento_id_idx ON observaciones (tratamiento_id)
  WHERE tratamiento_id IS NOT NULL;

CREATE INDEX tratamientos_predio_id_idx ON tratamientos (predio_id);
CREATE INDEX tratamientos_observacion_id_idx ON tratamientos (observacion_id);
CREATE INDEX tratamientos_estado_idx ON tratamientos (estado);
CREATE INDEX tratamientos_plaguicida_idx ON tratamientos (plaguicida_sag_id);

-- Triggers de seguimiento (migración 6), iguales: se eliminaron con la tabla anterior.
CREATE TRIGGER observaciones_seguimiento_coherente_insert
BEFORE INSERT ON observaciones
WHEN NOT (
  (NEW.tipo_registro = 'seguimiento_tratamiento'
    AND NEW.tratamiento_id IS NOT NULL AND NEW.evolucion_observada IS NOT NULL)
  OR (NEW.tipo_registro = 'deteccion_inicial'
    AND NEW.tratamiento_id IS NULL AND NEW.evolucion_observada IS NULL)
)
BEGIN
  SELECT RAISE(ABORT, 'seguimiento_incoherente');
END;

CREATE TRIGGER observaciones_seguimiento_coherente_update
BEFORE UPDATE OF tipo_registro, tratamiento_id, evolucion_observada ON observaciones
WHEN NOT (
  (NEW.tipo_registro = 'seguimiento_tratamiento'
    AND NEW.tratamiento_id IS NOT NULL AND NEW.evolucion_observada IS NOT NULL)
  OR (NEW.tipo_registro = 'deteccion_inicial'
    AND NEW.tratamiento_id IS NULL AND NEW.evolucion_observada IS NULL)
)
BEGIN
  SELECT RAISE(ABORT, 'seguimiento_incoherente');
END;

CREATE TRIGGER observaciones_seguimiento_tratamiento_insert
BEFORE INSERT ON observaciones
WHEN NEW.tratamiento_id IS NOT NULL AND NEW.sync_status <> 'synced' AND NOT EXISTS (
  SELECT 1 FROM tratamientos t
  WHERE t.id = NEW.tratamiento_id AND t.predio_id = NEW.predio_id AND t.estado IN ('prescrito', 'aplicado')
)
BEGIN
  SELECT RAISE(ABORT, 'tratamiento_no_vigente');
END;

CREATE TRIGGER observaciones_seguimiento_tratamiento_update
BEFORE UPDATE OF tratamiento_id, predio_id ON observaciones
WHEN NEW.tratamiento_id IS NOT NULL AND NEW.tratamiento_id IS NOT OLD.tratamiento_id
  AND NEW.sync_status <> 'synced' AND NOT EXISTS (
  SELECT 1 FROM tratamientos t
  WHERE t.id = NEW.tratamiento_id AND t.predio_id = NEW.predio_id AND t.estado IN ('prescrito', 'aplicado')
)
BEGIN
  SELECT RAISE(ABORT, 'tratamiento_no_vigente');
END;
`;
