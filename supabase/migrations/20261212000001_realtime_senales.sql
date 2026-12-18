-- Realtime como señal (Mejoras V3).
--
-- La app móvil abre, solo en primer plano, un canal `postgres_changes` sobre estas tablas. Cada
-- evento es solo una SEÑAL: la app no guarda su contenido, lanza la sincronización incremental de
-- siempre (`descargar_cambios`), que mantiene un solo camino de datos y la reconciliación.
--
-- - Realtime aplica la RLS de `select` existente a cada suscriptor antes de entregar INSERT y
--   UPDATE: no hacen falta políticas nuevas. Las políticas de estas tablas usan funciones
--   `private.*` con índice por predio (sin consultas caras por evento).
-- - La app NO se suscribe a DELETE: Supabase entrega los DELETE sin filtrar por RLS (solo la
--   clave primaria). Los borrados llegan por la reconciliación de la sincronización periódica.
-- - Tablas: observaciones (nuevas por revisar y dictámenes), predio_profesionales (invitaciones
--   y respuestas), tratamientos (prescripciones y seguimiento) y alertas_roya_recibidas
--   (alerta de roya cercana; ya no trae datos de origen).
-- - Sin push remoto: con la app cerrada no llega nada (docs/architecture/evaluacion_push_remoto.md).

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['observaciones', 'predio_profesionales', 'tratamientos', 'alertas_roya_recibidas'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
