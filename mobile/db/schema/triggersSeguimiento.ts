/**
 * Triggers de coherencia del seguimiento de tratamientos sobre `observaciones` (migración local 6).
 * Toda migración que reconstruye `observaciones` debe volver a crearlos: se eliminan con la tabla.
 * Las migraciones 6 y 10 los llevan en línea (historia); desde la 11 se reutiliza este bloque.
 */
export const TRIGGERS_SEGUIMIENTO_SQL = `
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
