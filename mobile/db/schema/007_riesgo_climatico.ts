/**
 * Migración local 7 (Bloque 4): última evaluación de riesgo climático de roya amarilla por
 * predio, para verla sin red (CLAUDE.md §5.12). Es solo local: no entra en `sync_queue` ni
 * existe en Supabase. Se borra en cascada con el predio (purga al perder el acceso).
 */
export const MIGRATION_007_SQL = `
CREATE TABLE riesgo_climatico (
  predio_id        TEXT PRIMARY KEY REFERENCES predios (id) ON DELETE CASCADE,
  consultado_at    TEXT NOT NULL,
  lat_consulta     REAL NOT NULL CHECK (lat_consulta BETWEEN -90 AND 90),
  lng_consulta     REAL NOT NULL CHECK (lng_consulta BETWEEN -180 AND 180),
  nivel            TEXT NOT NULL CHECK (nivel IN ('bajo', 'moderado', 'alto')),
  horas_favorables INTEGER NOT NULL CHECK (horas_favorables >= 0),
  ventanas         TEXT NOT NULL CHECK (json_valid(ventanas)),
  horas            TEXT NOT NULL CHECK (json_valid(horas)),
  notificadas      TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(notificadas))
);
`;
