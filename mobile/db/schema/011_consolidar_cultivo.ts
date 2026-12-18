/**
 * Migración local 11 (P2 + P3): el cultivo vive en `subparcelas`, que absorbe a `siembras`.
 * Espejo de supabase/migrations/20261127000001_consolidar_cultivo_subparcela.sql.
 *
 * - `subparcelas` agrega `fecha_siembra` y `variedad_trigo` pasa a ser obligatoria. El backfill usa
 *   la siembra más reciente del predio o `'sin_especificar'`.
 * - `observaciones` pierde `siembra_id` y agrega `variedad_trigo_snap` (obligatoria), una copia fija
 *   de la variedad. El backfill sigue el orden subparcela → siembra → `'sin_especificar'`. En
 *   Supabase la completa el trigger `derivar_variedad_observacion`. SQLite no puede modificar `NEW`
 *   en un trigger, así que aquí la deriva `createObservacion` al insertar.
 * - `tratamientos` agrega `subparcela_id`, renombra `ingrediente_activo` a `ingrediente_activo_snap`
 *   y deja `producto` nulable: es obligatorio solo en los `historico`, y en las prescripciones
 *   `producto`/`dosis` pasan a NULL. El vínculo usa dos FK, como en la migración 10: una simple
 *   `ON DELETE SET NULL` y una compuesta con `predio_id`.
 * - Vista `tratamientos_v`, con `producto_mostrado` y la subparcela.
 * - `sync_queue`: sale `siembras` y entra `anulaciones`. Se descartan las entradas y los cursores
 *   de siembras.
 * - Se elimina la tabla `siembras`.
 *
 * Reconstruye tablas referenciadas por `fotografias` y por `observaciones`, así que corre con
 * `foreign_keys = OFF` y verifica `PRAGMA foreign_key_check` (`sinClavesForaneas`).
 */

import { TRIGGERS_SEGUIMIENTO_SQL } from '@/db/schema/triggersSeguimiento';

const NOW = "(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";
const SYNC = `
  sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (sync_status IN ('pending', 'synced', 'error')),
  synced_at   TEXT`;

const FIN_CARENCIA = `CASE WHEN fecha_aplicacion IS NULL OR periodo_carencia_dias_snap IS NULL THEN NULL
    ELSE date(fecha_aplicacion, '+' || periodo_carencia_dias_snap || ' days') END`;

/** Siembra más reciente del predio `p` (la que se absorbe en sus subparcelas). */
const ULTIMA_SIEMBRA = (columna: string, p: string): string => `(
  SELECT ${columna} FROM siembras s WHERE s.predio_id = ${p}
  ORDER BY s.fecha_siembra IS NULL, s.fecha_siembra DESC, s.created_at DESC LIMIT 1)`;

const COLUMNAS_OBSERVACIONES = `id, predio_id, user_id, lat, lng, precision_gps_m, notas, clima_snapshot,
  fecha_observacion, created_at, sync_status, synced_at, subparcela_id, estado_revision, comentario_agronomo,
  revisado_por, fecha_revision, updated_at, tratamiento_id, tipo_registro, evolucion_observada`;

const COLUMNAS_TRATAMIENTOS = `id, predio_id, observacion_id, fecha_aplicacion,
  notas, created_at, sync_status, synced_at, estado, agronomo_id, plaguicida_sag_id, fecha_prescripcion,
  dosis_prescrita, numero_registro_sag_snap, nombre_comercial_snap, dosis_etiqueta_snap,
  periodo_carencia_dias_snap, tiempo_reingreso_horas_snap, aplicado_por, motivo_anulacion, updated_at`;

const COLUMNAS_COLA = `id, entidad, entidad_id, operacion, payload, intentos, ultimo_error, estado, created_at,
  revision, proximo_intento, bloqueada_por`;

export const MIGRATION_011_SQL = `
CREATE TABLE subparcelas_v11 (
  id                TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id         TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  nombre            TEXT NOT NULL CHECK (length(trim(nombre)) BETWEEN 1 AND 120),
  variedad_trigo    TEXT NOT NULL CHECK (length(trim(variedad_trigo)) BETWEEN 1 AND 120),
  fecha_siembra     TEXT CHECK (fecha_siembra IS NULL OR date(fecha_siembra) IS NOT NULL),
  area_hectareas    REAL NOT NULL CHECK (area_hectareas > 0),
  geometria_geojson TEXT NOT NULL CHECK (
    json_valid(geometria_geojson) AND json_extract(geometria_geojson, '$.type') = 'Polygon'
  ),
  created_at        TEXT NOT NULL DEFAULT ${NOW},
  updated_at        TEXT NOT NULL DEFAULT ${NOW},
  ${SYNC},
  UNIQUE (id, predio_id)
);
INSERT INTO subparcelas_v11 (id, predio_id, nombre, variedad_trigo, fecha_siembra, area_hectareas,
  geometria_geojson, created_at, updated_at, sync_status, synced_at)
SELECT sp.id, sp.predio_id, sp.nombre,
  COALESCE(NULLIF(trim(sp.variedad_trigo), ''),
           NULLIF(trim(${ULTIMA_SIEMBRA('s.variedad', 'sp.predio_id')}), ''),
           'sin_especificar'),
  ${ULTIMA_SIEMBRA('s.fecha_siembra', 'sp.predio_id')},
  sp.area_hectareas, sp.geometria_geojson, sp.created_at, sp.updated_at, sp.sync_status, sp.synced_at
FROM subparcelas sp;

CREATE TABLE observaciones_v11 (
  id                  TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id           TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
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
  variedad_trigo_snap TEXT NOT NULL CHECK (length(trim(variedad_trigo_snap)) BETWEEN 1 AND 120),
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
  FOREIGN KEY (subparcela_id, predio_id) REFERENCES subparcelas (id, predio_id)
);
INSERT INTO observaciones_v11 (${COLUMNAS_OBSERVACIONES}, variedad_trigo_snap)
SELECT ${COLUMNAS_OBSERVACIONES.replace(/(\w+)/g, 'o.$1')},
  COALESCE(
    (SELECT sp.variedad_trigo FROM subparcelas_v11 sp WHERE sp.id = o.subparcela_id),
    (SELECT NULLIF(trim(s.variedad), '') FROM siembras s WHERE s.id = o.siembra_id),
    'sin_especificar')
FROM observaciones o;

CREATE TABLE tratamientos_v11 (
  id                          TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  predio_id                   TEXT NOT NULL REFERENCES predios (id) ON DELETE CASCADE,
  observacion_id              TEXT,
  subparcela_id               TEXT REFERENCES subparcelas (id) ON DELETE SET NULL,
  producto                    TEXT,
  ingrediente_activo_snap     TEXT,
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
  FOREIGN KEY (subparcela_id, predio_id) REFERENCES subparcelas (id, predio_id),
  CONSTRAINT tratamientos_historico_fechado CHECK (
    estado <> 'historico' OR fecha_aplicacion IS NOT NULL
  ),
  CONSTRAINT tratamientos_producto_historico CHECK (
    estado <> 'historico' OR producto IS NOT NULL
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
  CONSTRAINT tratamientos_fin_carencia_coherente CHECK (fecha_fin_carencia IS (${FIN_CARENCIA}))
);
INSERT INTO tratamientos_v11 (${COLUMNAS_TRATAMIENTOS}, subparcela_id, producto, ingrediente_activo_snap,
  dosis, fecha_fin_carencia)
SELECT ${COLUMNAS_TRATAMIENTOS.replace(/(\w+)/g, 't.$1')},
  (SELECT o.subparcela_id FROM observaciones_v11 o
   WHERE o.id = t.observacion_id AND o.predio_id = t.predio_id),
  CASE WHEN t.estado = 'historico' THEN t.producto END,
  t.ingrediente_activo,
  CASE WHEN t.estado = 'historico' THEN t.dosis END,
  t.fecha_fin_carencia
FROM tratamientos t;

DROP TABLE tratamientos;
DROP TABLE observaciones;
DROP TABLE subparcelas;
DROP TABLE siembras;
ALTER TABLE subparcelas_v11 RENAME TO subparcelas;
ALTER TABLE observaciones_v11 RENAME TO observaciones;
ALTER TABLE tratamientos_v11 RENAME TO tratamientos;

CREATE INDEX subparcelas_predio_id_idx ON subparcelas (predio_id);

CREATE INDEX observaciones_predio_id_idx ON observaciones (predio_id);
CREATE INDEX observaciones_subparcela_id_idx ON observaciones (subparcela_id);
CREATE INDEX observaciones_estado_revision_idx ON observaciones (estado_revision);
CREATE INDEX observaciones_tratamiento_id_idx ON observaciones (tratamiento_id)
  WHERE tratamiento_id IS NOT NULL;

CREATE INDEX tratamientos_predio_id_idx ON tratamientos (predio_id);
CREATE INDEX tratamientos_observacion_id_idx ON tratamientos (observacion_id);
CREATE INDEX tratamientos_subparcela_id_idx ON tratamientos (subparcela_id);
CREATE INDEX tratamientos_estado_idx ON tratamientos (estado);
CREATE INDEX tratamientos_plaguicida_idx ON tratamientos (plaguicida_sag_id);

CREATE VIEW tratamientos_v AS
SELECT t.*,
  COALESCE(t.nombre_comercial_snap, t.producto) AS producto_mostrado,
  sp.nombre AS subparcela_nombre,
  sp.area_hectareas AS subparcela_area_hectareas
FROM tratamientos t
LEFT JOIN subparcelas sp ON sp.id = t.subparcela_id;

-- Triggers de seguimiento (migración 6), iguales: se eliminaron con la tabla anterior.
${TRIGGERS_SEGUIMIENTO_SQL}
DELETE FROM sync_queue WHERE entidad = 'siembras';
DELETE FROM app_meta WHERE clave LIKE 'descarga:siembras:%';

CREATE TABLE sync_queue_v11 (
  id              TEXT PRIMARY KEY NOT NULL CHECK (length(id) = 36),
  entidad         TEXT NOT NULL CHECK (entidad IN (
    'predios', 'subparcelas', 'observaciones', 'fotografias', 'predicciones_ia',
    'tratamientos', 'dictamenes', 'prescripciones', 'anulaciones', 'aplicaciones'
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
INSERT INTO sync_queue_v11 (${COLUMNAS_COLA}) SELECT ${COLUMNAS_COLA} FROM sync_queue;
DROP TABLE sync_queue;
ALTER TABLE sync_queue_v11 RENAME TO sync_queue;
CREATE INDEX sync_queue_estado_idx ON sync_queue (estado, created_at);
CREATE INDEX sync_queue_proximo_idx ON sync_queue (estado, proximo_intento);
`;
