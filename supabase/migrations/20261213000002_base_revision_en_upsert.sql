-- ---------------------------------------------------------------------------
-- La base de la edición sobrevive al upsert (QA final en emuladores)
--
-- La app sube las observaciones con upsert (`INSERT ... ON CONFLICT (id) DO UPDATE`). En
-- PostgreSQL el trigger BEFORE INSERT se ejecuta ANTES de detectar el conflicto, y su rama INSERT
-- reescribía `estado_revision := 'pendiente_revision'` en la fila propuesta. El `DO UPDATE` recibe
-- esa fila como EXCLUDED, así que la base que llegaba a la rama UPDATE era SIEMPRE
-- 'pendiente_revision' y la respuesta a «requiere antecedentes» nunca reiniciaba la revisión
-- (ni editando notas ni agregando fotos).
--
-- Ahora la rama INSERT solo fuerza la revisión inicial si la fila aún no existe. Si ya existe, es
-- el camino del upsert hacia UPDATE: se deja pasar la base tal cual y la rama UPDATE decide y
-- restaura la revisión desde OLD, como siempre. Un INSERT puro sobre una fila existente fallaría
-- igual por la clave primaria, así que no abre ninguna vía para escribir la revisión.
-- ---------------------------------------------------------------------------
create or replace function private.proteger_revision_observacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_cliente text;
begin
  if coalesce(current_setting('roya.contexto', true), '') = 'dictamen' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Upsert de una fila existente: la base viaja intacta a la rama UPDATE (que restaura OLD).
    if exists (select 1 from public.observaciones o where o.id = new.id) then
      return new;
    end if;
    new.estado_revision := 'pendiente_revision';
    new.comentario_agronomo := null;
    new.revisado_por := null;
    new.fecha_revision := null;
    return new;
  end if;

  -- Estado que el cliente veía al editar (solo se usa para decidir; no se guarda).
  base_cliente := new.estado_revision;

  new.estado_revision := old.estado_revision;
  new.comentario_agronomo := old.comentario_agronomo;
  new.revisado_por := old.revisado_por;
  new.fecha_revision := old.fecha_revision;

  -- El agricultor responde a la solicitud de antecedentes editando la observación (notas,
  -- subparcela o fotos: tras cambiar fotos la app vuelve a subir la observación).
  if old.estado_revision = 'requiere_antecedentes' and base_cliente = 'requiere_antecedentes' then
    new.estado_revision := 'pendiente_revision';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_revision_observacion() from public, anon, authenticated;
