-- Fase 0 · Bucket privado de evidencias fotográficas
-- Convención de ruta: {user_id}/{predio_id}/{observacion_id}/{fotografia_id}.jpg
-- Acceso solo autenticado vía políticas RLS o URLs firmadas.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidencias-campo', 'evidencias-campo', false, 5242880, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy evidencias_select on storage.objects for select to authenticated
  using (
    bucket_id = 'evidencias-campo'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.es_dueno_predio_texto((storage.foldername(name))[2])
  );

create policy evidencias_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidencias-campo'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.es_dueno_predio_texto((storage.foldername(name))[2])
  );

-- Necesaria para reintentos idempotentes de subida (upsert).
create policy evidencias_update on storage.objects for update to authenticated
  using (
    bucket_id = 'evidencias-campo'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.es_dueno_predio_texto((storage.foldername(name))[2])
  )
  with check (
    bucket_id = 'evidencias-campo'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.es_dueno_predio_texto((storage.foldername(name))[2])
  );

create policy evidencias_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'evidencias-campo'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.es_dueno_predio_texto((storage.foldername(name))[2])
  );
