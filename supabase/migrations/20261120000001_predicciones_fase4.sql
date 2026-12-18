-- Fase 4 · predicciones_ia: idempotencia por (fotografía, checkpoint)
-- El backend registra a lo sumo UNA predicción por fotografía y versión de checkpoint; los
-- reintentos usan INSERT ... ON CONFLICT (fotografia_id, checkpoint_version) DO NOTHING.
--
-- El CHECK de clase_predicha con las 5 clases está en 20261121000001_clases_checkpoint.sql.

alter table public.predicciones_ia
  add constraint predicciones_ia_fotografia_checkpoint_key
  unique (fotografia_id, checkpoint_version);

-- El índice único cubre las búsquedas por fotografia_id: el índice simple sobra.
drop index if exists public.predicciones_ia_fotografia_id_idx;

alter table public.predicciones_ia
  add constraint predicciones_ia_checkpoint_version_no_vacia
  check (length(btrim(checkpoint_version)) > 0);

alter table public.predicciones_ia
  add constraint predicciones_ia_modelo_arquitectura_check
  check (modelo_arquitectura = 'EfficientNetB0');
