/**
 * Migración local 13: límite del predio (espejo de `supabase/migrations/20261212000002_limite_predio.sql`).
 *
 * `limite_geojson` es el GeoJSON `Polygon` (WGS84, [lng, lat]) del contorno del predio: neutro, sin
 * estado del cultivo; las subparcelas van dentro. En Supabase es obligatorio. SQLite no admite
 * `ADD COLUMN … NOT NULL` sin valor por defecto: la obligatoriedad la aplican `createPredio` y
 * `updatePredio` (y el mapper de subida, que rechaza un predio sin límite). `lat`/`lng` pasan a ser
 * el centroide del límite (el servidor recalcula `ubicacion` igual).
 */
export const MIGRATION_013_SQL = `
ALTER TABLE predios ADD COLUMN limite_geojson TEXT;
`;
