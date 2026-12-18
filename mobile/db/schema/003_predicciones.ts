/**
 * Migración local 3 (Fase 5): las predicciones las registra el servidor y se guardan en
 * local como copia ya sincronizada (nunca pasan por `sync_queue`). Una por fotografía y
 * versión de checkpoint, igual que la restricción remota.
 */
export const MIGRATION_003_SQL = `
DROP INDEX IF EXISTS predicciones_ia_fotografia_id_idx;
CREATE UNIQUE INDEX predicciones_ia_foto_checkpoint_uq
  ON predicciones_ia (fotografia_id, checkpoint_version);
`;
