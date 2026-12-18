-- ---------------------------------------------------------------------------
-- Fotos editables hasta el dictamen y respuesta a «requiere antecedentes» con fotos (QA final)
--
-- 1. El agricultor responde a una solicitud de antecedentes editando la observación: notas,
--    subparcela o FOTOS. Antes el reinicio exigía un cambio de `notas`, así que responder solo
--    con fotos nuevas dejaba la observación en `requiere_antecedentes`. Ahora basta con que la
--    subida traiga como base (`estado_revision` que el cliente veía al editar) la solicitud: la
--    app vuelve a subir la observación tras agregar o quitar fotos. La regla de la base
--    (migración 20261209000001) se mantiene: una edición anterior a la solicitud no la cierra.
--
-- 2. Tras un dictamen final (`aceptada` o `rechazada`) las fotos son evidencia: no se agregan ni
--    se borran (la app tampoco lo ofrece). Borrar la observación completa sigue cascada a sus
--    fotos: en esa cascada la observación ya no es visible y el trigger no bloquea.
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

create or replace function private.fotos_hasta_dictamen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_obs uuid := case when tg_op = 'DELETE' then old.observacion_id else new.observacion_id end;
  v_estado text;
begin
  -- Reintento idempotente de una foto ya subida (upsert ON CONFLICT): no es una foto nueva.
  if tg_op = 'INSERT' and exists (select 1 from public.fotografias f where f.id = new.id) then
    return new;
  end if;
  select o.estado_revision into v_estado from public.observaciones o where o.id = v_obs;
  -- Sin observación visible (borrado en cascada de la observación completa): se permite.
  if v_estado in ('aceptada', 'rechazada') then
    raise exception 'La observación ya tiene dictamen: sus fotos no se modifican'
      using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function private.fotos_hasta_dictamen() from public, anon, authenticated;

drop trigger if exists fotografias_hasta_dictamen on public.fotografias;
create trigger fotografias_hasta_dictamen
  before insert or delete on public.fotografias
  for each row execute function private.fotos_hasta_dictamen();
