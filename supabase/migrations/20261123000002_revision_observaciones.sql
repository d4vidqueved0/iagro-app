-- Fase 8 · Dictamen profesional de observaciones y lectura para profesionales asignados
-- (SPEC §2.3, CLAUDE.md §1 y §5.8)
--
-- La predicción de IA es preliminar; el dictamen lo emite un agrónomo asignado mediante la RPC
-- `dictaminar_observacion`. Un trigger conserva las columnas de revisión ante cualquier otro
-- actor (p. ej. el upsert completo con que sincroniza el agricultor).

-- ---------------------------------------------------------------------------
-- Columnas de revisión y `updated_at` para la descarga incremental
-- ---------------------------------------------------------------------------
alter table public.observaciones
  add column estado_revision text not null default 'pendiente_revision'
    constraint observaciones_estado_revision_check check (
      estado_revision in ('pendiente_revision', 'requiere_antecedentes', 'aceptada', 'rechazada')
    ),
  add column comentario_agronomo text
    constraint observaciones_comentario_agronomo_check check (
      comentario_agronomo is null or char_length(btrim(comentario_agronomo)) between 1 and 2000
    ),
  add column revisado_por uuid references auth.users (id) on delete set null,
  add column fecha_revision timestamptz,
  add column updated_at timestamptz not null default now();

alter table public.observaciones
  -- Todo dictamen deja fecha; `pendiente_revision` puede conservar el último dictamen como historia
  -- (cuando el agricultor responde a `requiere_antecedentes`).
  add constraint observaciones_revision_fechada check (
    estado_revision = 'pendiente_revision' or fecha_revision is not null
  ),
  add constraint observaciones_revision_comentada check (
    estado_revision not in ('requiere_antecedentes', 'rechazada') or comentario_agronomo is not null
  );

create index observaciones_estado_revision_idx on public.observaciones (predio_id, estado_revision);
create index observaciones_updated_at_idx on public.observaciones (predio_id, updated_at);

create trigger observaciones_set_updated_at
  before update on public.observaciones
  for each row execute function public.set_updated_at();

-- siembras tampoco tenía `updated_at` (necesario para la descarga incremental).
alter table public.siembras add column updated_at timestamptz not null default now();
create trigger siembras_set_updated_at
  before update on public.siembras
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Protección de las columnas de revisión
-- `roya.contexto` solo lo fija (de forma local a la transacción) una RPC SECURITY DEFINER;
-- PostgREST no expone `set_config`.
-- ---------------------------------------------------------------------------
create function private.proteger_revision_observacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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

  new.estado_revision := old.estado_revision;
  new.comentario_agronomo := old.comentario_agronomo;
  new.revisado_por := old.revisado_por;
  new.fecha_revision := old.fecha_revision;

  -- El agricultor responde a la solicitud de antecedentes editando las notas.
  if old.estado_revision = 'requiere_antecedentes' and new.notas is distinct from old.notas then
    new.estado_revision := 'pendiente_revision';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_revision_observacion() from public, anon, authenticated;

-- El nombre empieza por "a_" para ejecutarse antes que `observaciones_set_updated_at`.
create trigger observaciones_a_proteger_revision
  before insert or update on public.observaciones
  for each row execute function private.proteger_revision_observacion();

-- ---------------------------------------------------------------------------
-- RPC de dictamen (FastAPI la llama con el JWT del agrónomo)
-- ---------------------------------------------------------------------------
create function public.dictaminar_observacion(
  p_observacion_id uuid,
  p_estado text,
  p_comentario text
)
returns table (
  id                  uuid,
  predio_id           uuid,
  estado_revision     text,
  comentario_agronomo text,
  revisado_por        uuid,
  fecha_revision      timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_obs public.observaciones;
  v_comentario text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  select * into v_obs from public.observaciones o where o.id = p_observacion_id for update;

  if not found or not private.puede_ver_predio(v_obs.predio_id) then
    raise exception 'Observación no encontrada' using errcode = 'P0002';
  end if;
  if not private.es_profesional_predio(v_obs.predio_id, true) then
    raise exception 'Solo un agrónomo asignado al predio puede dictaminar' using errcode = '42501';
  end if;
  if p_estado is null or p_estado not in ('requiere_antecedentes', 'aceptada', 'rechazada') then
    raise exception 'Estado de revisión inválido' using errcode = '22023';
  end if;
  if p_estado in ('requiere_antecedentes', 'rechazada') and v_comentario is null then
    raise exception 'El comentario es obligatorio para este dictamen' using errcode = '22023';
  end if;
  if v_comentario is not null and char_length(v_comentario) > 2000 then
    raise exception 'El comentario supera los 2000 caracteres' using errcode = '22023';
  end if;

  -- Idempotencia: el mismo dictamen del mismo agrónomo no cambia nada (ni la fecha).
  if v_obs.estado_revision = p_estado
     and v_obs.revisado_por = v_uid
     and v_obs.comentario_agronomo is not distinct from v_comentario then
    return query select v_obs.id, v_obs.predio_id, v_obs.estado_revision,
      v_obs.comentario_agronomo, v_obs.revisado_por, v_obs.fecha_revision;
    return;
  end if;

  -- Una observación con prescripciones vigentes no puede dejar de estar aceptada.
  if v_obs.estado_revision = 'aceptada' and p_estado <> 'aceptada' and exists (
    select 1 from public.tratamientos t
    where t.observacion_id = v_obs.id and t.estado in ('prescrito', 'aplicado')
  ) then
    raise exception 'La observación tiene tratamientos prescritos; anúlelos antes de cambiar el dictamen'
      using errcode = 'RY409';
  end if;

  perform set_config('roya.contexto', 'dictamen', true);
  update public.observaciones o
  set estado_revision = p_estado,
      comentario_agronomo = v_comentario,
      revisado_por = v_uid,
      -- Hora real del dictamen (no la del inicio de la transacción).
      fecha_revision = clock_timestamp()
  where o.id = v_obs.id
  returning * into v_obs;
  perform set_config('roya.contexto', '', true);

  return query select v_obs.id, v_obs.predio_id, v_obs.estado_revision,
    v_obs.comentario_agronomo, v_obs.revisado_por, v_obs.fecha_revision;
end;
$$;

revoke all on function public.dictaminar_observacion(uuid, text, text) from public, anon;
grant execute on function public.dictaminar_observacion(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Lectura para profesionales asignados (las políticas de escritura del dueño no cambian;
-- las políticas permisivas se combinan con OR)
-- ---------------------------------------------------------------------------
create policy predios_select_profesional on public.predios for select to authenticated
  using ((select private.es_profesional_predio(id, false)));

create policy subparcelas_select_profesional on public.subparcelas for select to authenticated
  using ((select private.es_profesional_predio(predio_id, false)));

create policy siembras_select_profesional on public.siembras for select to authenticated
  using ((select private.es_profesional_predio(predio_id, false)));

create policy observaciones_select_profesional on public.observaciones for select to authenticated
  using ((select private.es_profesional_predio(predio_id, false)));

create policy fotografias_select_profesional on public.fotografias for select to authenticated
  using ((select private.es_profesional_observacion(observacion_id)));

create policy predicciones_ia_select_profesional on public.predicciones_ia for select to authenticated
  using ((select private.es_profesional_fotografia(fotografia_id)));

create policy tratamientos_select_profesional on public.tratamientos for select to authenticated
  using ((select private.es_profesional_predio(predio_id, false)));

-- Storage: el profesional lee (no escribe) las evidencias del predio asignado.
create policy evidencias_select_profesional on storage.objects for select to authenticated
  using (
    bucket_id = 'evidencias-campo'
    and private.es_profesional_ruta((storage.foldername(name))[1], (storage.foldername(name))[2])
  );

comment on column public.observaciones.estado_revision is
  'Dictamen del agrónomo asignado. La predicción de IA es preliminar y no autoriza tratamientos.';
