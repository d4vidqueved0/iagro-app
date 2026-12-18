/**
 * Migración local 6 (Bloque 3): seguimiento temporal de tratamientos. Espejo de
 * supabase/migrations/20261124000001_seguimiento_tratamientos.sql.
 *
 * Adaptaciones a SQLite:
 * - `ALTER TABLE ... ADD COLUMN` admite CHECK de una columna, pero no un CHECK entre columnas
 *   ni una FK compuesta. La coherencia (un control lleva tratamiento y evolución; una detección
 *   inicial, ninguno) y que el tratamiento sea del mismo predio y esté `prescrito` o `aplicado`
 *   se exigen con triggers, sin reconstruir `observaciones` (la referencian las fotos).
 * - Sin FK local a `tratamientos`: la descarga baja `observaciones` antes que `tratamientos` (que
 *   a su vez apunta a `observaciones`), así que un control descargado puede llegar antes que su
 *   tratamiento. La verificación del tratamiento se aplica a lo que crea el usuario en el
 *   teléfono (`sync_status` distinto de `synced`); lo descargado ya lo validó Supabase (FK
 *   compuesta y trigger `validar_seguimiento_tratamiento`).
 */
export const MIGRATION_006_SQL = `
ALTER TABLE observaciones ADD COLUMN tratamiento_id TEXT CHECK (tratamiento_id IS NULL OR length(tratamiento_id) = 36);
ALTER TABLE observaciones ADD COLUMN tipo_registro TEXT NOT NULL DEFAULT 'deteccion_inicial'
  CHECK (tipo_registro IN ('deteccion_inicial', 'seguimiento_tratamiento'));
ALTER TABLE observaciones ADD COLUMN evolucion_observada TEXT
  CHECK (evolucion_observada IS NULL
    OR evolucion_observada IN ('en_mejoria', 'sin_cambios', 'empeorando', 'controlado'));

CREATE INDEX observaciones_tratamiento_id_idx ON observaciones (tratamiento_id)
  WHERE tratamiento_id IS NOT NULL;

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
