/**
 * Migración local 2 (Fase 3): control de concurrencia y reintentos de `sync_queue`.
 * - `revision`: aumenta cada vez que se reencola la misma entidad; una entrada solo se
 *   cierra si su revisión no cambió durante el envío.
 * - `proximo_intento`: espera exponencial ante errores transitorios.
 * - `bloqueada_por`: entidad padre que aún no se sincroniza (no cuenta como intento).
 */
export const MIGRATION_002_SQL = `
ALTER TABLE sync_queue ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1);
ALTER TABLE sync_queue ADD COLUMN proximo_intento TEXT;
ALTER TABLE sync_queue ADD COLUMN bloqueada_por TEXT;
CREATE INDEX sync_queue_proximo_idx ON sync_queue (estado, proximo_intento);
`;
