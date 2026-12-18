/**
 * Migración local 8 (IAgro): datos de contacto del perfil y solicitud del rol agrónomo.
 * Espejo de supabase/migrations/20261125000001_perfil_contacto.sql.
 *
 * - `perfiles` (réplica de solo lectura de `mi_perfil()`): `telefono`, `estado_solicitud_agronomo`
 *   y `registro_profesional`. Quedan en la base cifrada con SQLCipher (CLAUDE.md §5.1).
 * - `predio_profesionales`: `telefono` del profesional, que el servidor entrega solo con la
 *   asignación activa y aceptada.
 */
export const MIGRATION_008_SQL = `
ALTER TABLE perfiles ADD COLUMN telefono TEXT;
ALTER TABLE perfiles ADD COLUMN estado_solicitud_agronomo TEXT NOT NULL DEFAULT 'ninguna'
  CHECK (estado_solicitud_agronomo IN ('ninguna', 'pendiente', 'aprobada', 'rechazada'));
ALTER TABLE perfiles ADD COLUMN registro_profesional TEXT;
ALTER TABLE predio_profesionales ADD COLUMN telefono TEXT;
`;
