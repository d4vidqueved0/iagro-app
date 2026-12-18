-- predicciones_ia.clase_predicha: solo las 5 clases del checkpoint effb0-2026-11-11-e11.
-- Orden y nombres espejo de backend/app/ml/classes.py (CLASES) y mobile/types/inferencia.ts.
-- Entrenamiento → identificador: Brown rust → roya_parda, Healthy → sano,
-- Loose Smut → carbon_volador, Septoria → septoria, Yellow rust → roya_amarilla.

alter table public.predicciones_ia
  add constraint predicciones_ia_clase_predicha_check
  check (clase_predicha in ('roya_parda', 'sano', 'carbon_volador', 'septoria', 'roya_amarilla'));
