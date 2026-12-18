-- Fase 8 · Prescripción (agrónomo) → aplicación (agricultor) de tratamientos con catálogo SAG
-- (SPEC §2.6, CLAUDE.md §5.8)
--
-- Estados: historico (registros previos, sin prescripción) · prescrito · aplicado · anulado.
-- - `prescribir_tratamiento`: solo agrónomo asignado, sobre una observación `aceptada` y con un
--   producto `vigente` para trigo. El servidor copia desde el catálogo los datos de etiqueta
--   (copia fija inmutable); lo que envíe el cliente se ignora.
-- - `registrar_aplicacion`: solo el dueño del predio, prescrito → aplicado.
-- - `anular_prescripcion`: solo agrónomo asignado, prescrito → anulado.
-- La IA nunca autoriza: no existe ninguna vía de prescripción desde `predicciones_ia`.

-- ---------------------------------------------------------------------------
-- Columnas
-- ---------------------------------------------------------------------------
alter table public.tratamientos
  add column estado text not null default 'historico'
    constraint tratamientos_estado_check check (estado in ('historico', 'prescrito', 'aplicado', 'anulado')),
  add column agronomo_id uuid references auth.users (id) on delete set null,
  add column plaguicida_sag_id uuid references public.catalogo_plaguicidas_sag (id) on delete restrict,
  add column fecha_prescripcion timestamptz,
  add column dosis_prescrita text
    constraint tratamientos_dosis_prescrita_check check (
      dosis_prescrita is null or char_length(btrim(dosis_prescrita)) between 1 and 200
    ),
  add column numero_registro_sag_snap text,
  add column nombre_comercial_snap text,
  add column dosis_etiqueta_snap text,
  add column periodo_carencia_dias_snap integer
    constraint tratamientos_carencia_snap_check check (periodo_carencia_dias_snap >= 0),
  add column tiempo_reingreso_horas_snap integer
    constraint tratamientos_reingreso_snap_check check (tiempo_reingreso_horas_snap >= 0),
  add column aplicado_por uuid references auth.users (id) on delete set null,
  add column motivo_anulacion text
    constraint tratamientos_motivo_anulacion_check check (
      motivo_anulacion is null or char_length(btrim(motivo_anulacion)) between 1 and 500
    ),
  add column fecha_fin_carencia date
    generated always as (fecha_aplicacion + periodo_carencia_dias_snap) stored,
  add column updated_at timestamptz not null default now();

-- Una prescripción todavía no tiene fecha de aplicación.
alter table public.tratamientos alter column fecha_aplicacion drop not null;

alter table public.tratamientos
  add constraint tratamientos_historico_fechado check (
    estado <> 'historico' or fecha_aplicacion is not null
  ),
  add constraint tratamientos_prescripcion_completa check (
    estado = 'historico' or (
      plaguicida_sag_id is not null
      and fecha_prescripcion is not null
      and dosis_prescrita is not null
      and numero_registro_sag_snap is not null
      and nombre_comercial_snap is not null
      and dosis_etiqueta_snap is not null
      and periodo_carencia_dias_snap is not null
      and tiempo_reingreso_horas_snap is not null
    )
  ),
  add constraint tratamientos_aplicacion_coherente check (
    (estado = 'aplicado' and fecha_aplicacion is not null)
    or (estado in ('prescrito', 'anulado') and fecha_aplicacion is null)
    or estado = 'historico'
  ),
  add constraint tratamientos_anulacion_motivada check (
    (estado = 'anulado') = (motivo_anulacion is not null)
  );

create index tratamientos_estado_idx on public.tratamientos (predio_id, estado);
create index tratamientos_updated_at_idx on public.tratamientos (predio_id, updated_at);
create index tratamientos_plaguicida_idx on public.tratamientos (plaguicida_sag_id);

-- ---------------------------------------------------------------------------
-- Protección: fuera de las RPC solo se admiten registros `historico` sin datos de prescripción,
-- y una prescripción no se modifica. La acción referencial `ON DELETE SET NULL (observacion_id)`
-- (al borrar la observación) se permite.
-- ---------------------------------------------------------------------------
create function private.proteger_tratamiento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_esperado public.tratamientos;
begin
  if coalesce(current_setting('roya.contexto', true), '') = 'tratamiento' then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.estado <> 'historico' then
    v_esperado := old;
    v_esperado.observacion_id := new.observacion_id;
    v_esperado.fecha_fin_carencia := new.fecha_fin_carencia;  -- generada: nula en BEFORE
    v_esperado.updated_at := new.updated_at;
    if new.observacion_id is null and new is not distinct from v_esperado then
      return new;
    end if;
    raise exception 'Una prescripción solo se modifica con registrar_aplicacion o anular_prescripcion'
      using errcode = '42501';
  end if;

  new.estado := 'historico';
  new.agronomo_id := null;
  new.plaguicida_sag_id := null;
  new.fecha_prescripcion := null;
  new.dosis_prescrita := null;
  new.numero_registro_sag_snap := null;
  new.nombre_comercial_snap := null;
  new.dosis_etiqueta_snap := null;
  new.periodo_carencia_dias_snap := null;
  new.tiempo_reingreso_horas_snap := null;
  new.aplicado_por := null;
  new.motivo_anulacion := null;
  return new;
end;
$$;

revoke all on function private.proteger_tratamiento() from public, anon, authenticated;

-- "a_" para ejecutarse antes que `tratamientos_set_updated_at`.
create trigger tratamientos_a_proteger
  before insert or update on public.tratamientos
  for each row execute function private.proteger_tratamiento();

create trigger tratamientos_set_updated_at
  before update on public.tratamientos
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Políticas: el dueño solo escribe directamente registros `historico` (el trigger lo fuerza);
-- solo puede borrar `historico`. Prescribir, aplicar y anular van por RPC.
-- ---------------------------------------------------------------------------
drop policy tratamientos_insert on public.tratamientos;
drop policy tratamientos_update on public.tratamientos;
drop policy tratamientos_delete on public.tratamientos;

create policy tratamientos_insert on public.tratamientos for insert to authenticated
  with check ((select private.es_dueno_predio(predio_id)) and estado = 'historico');
create policy tratamientos_update on public.tratamientos for update to authenticated
  using ((select private.es_dueno_predio(predio_id)) and estado = 'historico')
  with check ((select private.es_dueno_predio(predio_id)) and estado = 'historico');
create policy tratamientos_delete on public.tratamientos for delete to authenticated
  using ((select private.es_dueno_predio(predio_id)) and estado = 'historico');

-- ---------------------------------------------------------------------------
-- RPC
-- Códigos: 42501 sin autorización · P0002 inexistente o no visible · 22023 datos inválidos ·
-- RY409 conflicto de negocio (producto no vigente, observación no aceptada, estado incompatible).
-- ---------------------------------------------------------------------------
create function public.prescribir_tratamiento(
  p_id uuid,
  p_observacion_id uuid,
  p_plaguicida_sag_id uuid,
  p_dosis_prescrita text,
  p_notas text default null
)
returns setof public.tratamientos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_obs public.observaciones;
  v_prod public.catalogo_plaguicidas_sag;
  v_existente public.tratamientos;
  v_dosis text := nullif(btrim(coalesce(p_dosis_prescrita, '')), '');
  v_notas text := nullif(btrim(coalesce(p_notas, '')), '');
begin
  if p_id is null then
    raise exception 'Falta el identificador del tratamiento' using errcode = '22023';
  end if;

  select * into v_obs from public.observaciones o where o.id = p_observacion_id;
  if not found or not private.puede_ver_predio(v_obs.predio_id) then
    raise exception 'Observación no encontrada' using errcode = 'P0002';
  end if;
  if not private.es_profesional_predio(v_obs.predio_id, true) then
    raise exception 'Solo un agrónomo asignado al predio puede prescribir' using errcode = '42501';
  end if;

  -- Idempotencia por el UUID de cliente.
  select * into v_existente from public.tratamientos t where t.id = p_id;
  if found then
    if v_existente.predio_id = v_obs.predio_id
       and v_existente.observacion_id = p_observacion_id
       and v_existente.plaguicida_sag_id = p_plaguicida_sag_id
       and v_existente.agronomo_id = v_uid then
      return next v_existente;
      return;
    end if;
    raise exception 'El identificador ya corresponde a otro tratamiento' using errcode = 'RY409';
  end if;

  if v_obs.estado_revision <> 'aceptada' then
    raise exception 'Solo se prescribe sobre observaciones aceptadas por un agrónomo'
      using errcode = 'RY409';
  end if;
  if v_dosis is null or char_length(v_dosis) > 200 then
    raise exception 'La dosis prescrita es obligatoria (máximo 200 caracteres)' using errcode = '22023';
  end if;
  if v_notas is not null and char_length(v_notas) > 2000 then
    raise exception 'Las notas superan los 2000 caracteres' using errcode = '22023';
  end if;

  select * into v_prod from public.catalogo_plaguicidas_sag c where c.id = p_plaguicida_sag_id;
  if not found then
    raise exception 'Producto no encontrado en el catálogo SAG' using errcode = 'P0002';
  end if;
  if v_prod.estado_vigencia <> 'vigente' then
    raise exception 'El producto % no está vigente en el catálogo SAG (%)',
      v_prod.numero_registro_sag, v_prod.estado_vigencia using errcode = 'RY409';
  end if;
  if not ('trigo' = any (v_prod.cultivo_autorizado)) then
    raise exception 'El producto % no está autorizado para trigo', v_prod.numero_registro_sag
      using errcode = 'RY409';
  end if;

  perform set_config('roya.contexto', 'tratamiento', true);
  return query
  insert into public.tratamientos (
    id, predio_id, observacion_id, producto, ingrediente_activo, dosis, fecha_aplicacion, notas,
    estado, agronomo_id, plaguicida_sag_id, fecha_prescripcion, dosis_prescrita,
    numero_registro_sag_snap, nombre_comercial_snap, dosis_etiqueta_snap,
    periodo_carencia_dias_snap, tiempo_reingreso_horas_snap
  ) values (
    p_id, v_obs.predio_id, v_obs.id, v_prod.nombre_comercial, v_prod.ingrediente_activo, v_dosis,
    null, v_notas,
    'prescrito', v_uid, v_prod.id, now(), v_dosis,
    v_prod.numero_registro_sag, v_prod.nombre_comercial, v_prod.dosis_etiqueta,
    v_prod.periodo_carencia_dias, v_prod.tiempo_reingreso_horas
  )
  returning *;
  perform set_config('roya.contexto', '', true);
end;
$$;

create function public.registrar_aplicacion(
  p_tratamiento_id uuid,
  p_fecha_aplicacion date,
  p_notas text default null
)
returns setof public.tratamientos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_t public.tratamientos;
  v_notas text := nullif(btrim(coalesce(p_notas, '')), '');
  v_hoy date := (now() at time zone 'America/Santiago')::date;
begin
  select * into v_t from public.tratamientos t where t.id = p_tratamiento_id for update;
  if not found or not private.puede_ver_predio(v_t.predio_id) then
    raise exception 'Tratamiento no encontrado' using errcode = 'P0002';
  end if;
  if not private.es_dueno_predio(v_t.predio_id) then
    raise exception 'Solo el dueño del predio registra la aplicación' using errcode = '42501';
  end if;
  if p_fecha_aplicacion is null or p_fecha_aplicacion > v_hoy then
    raise exception 'La fecha de aplicación es obligatoria y no puede ser futura' using errcode = '22023';
  end if;
  if v_notas is not null and char_length(v_notas) > 2000 then
    raise exception 'Las notas superan los 2000 caracteres' using errcode = '22023';
  end if;

  if v_t.estado = 'aplicado' then
    if v_t.fecha_aplicacion = p_fecha_aplicacion then
      return next v_t;
      return;
    end if;
    raise exception 'El tratamiento ya tiene registrada otra fecha de aplicación' using errcode = 'RY409';
  end if;
  if v_t.estado <> 'prescrito' then
    raise exception 'Solo se registra la aplicación de un tratamiento prescrito (estado: %)', v_t.estado
      using errcode = 'RY409';
  end if;
  if p_fecha_aplicacion < (v_t.fecha_prescripcion at time zone 'America/Santiago')::date then
    raise exception 'La aplicación no puede ser anterior a la prescripción' using errcode = '22023';
  end if;

  perform set_config('roya.contexto', 'tratamiento', true);
  return query
  update public.tratamientos t
  set estado = 'aplicado',
      fecha_aplicacion = p_fecha_aplicacion,
      aplicado_por = v_uid,
      notas = coalesce(v_notas, t.notas)
  where t.id = v_t.id
  returning t.*;
  perform set_config('roya.contexto', '', true);
end;
$$;

create function public.anular_prescripcion(p_tratamiento_id uuid, p_motivo text)
returns setof public.tratamientos
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.tratamientos;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  select * into v_t from public.tratamientos t where t.id = p_tratamiento_id for update;
  if not found or not private.puede_ver_predio(v_t.predio_id) then
    raise exception 'Tratamiento no encontrado' using errcode = 'P0002';
  end if;
  if not private.es_profesional_predio(v_t.predio_id, true) then
    raise exception 'Solo un agrónomo asignado al predio puede anular la prescripción' using errcode = '42501';
  end if;
  if v_motivo is null or char_length(v_motivo) > 500 then
    raise exception 'El motivo es obligatorio (máximo 500 caracteres)' using errcode = '22023';
  end if;

  if v_t.estado = 'anulado' then
    return next v_t;
    return;
  end if;
  if v_t.estado <> 'prescrito' then
    raise exception 'Solo se anula un tratamiento prescrito y no aplicado (estado: %)', v_t.estado
      using errcode = 'RY409';
  end if;

  perform set_config('roya.contexto', 'tratamiento', true);
  return query
  update public.tratamientos t
  set estado = 'anulado', motivo_anulacion = v_motivo
  where t.id = v_t.id
  returning t.*;
  perform set_config('roya.contexto', '', true);
end;
$$;

revoke all on function
  public.prescribir_tratamiento(uuid, uuid, uuid, text, text),
  public.registrar_aplicacion(uuid, date, text),
  public.anular_prescripcion(uuid, text)
from public, anon;

grant execute on function
  public.prescribir_tratamiento(uuid, uuid, uuid, text, text),
  public.registrar_aplicacion(uuid, date, text),
  public.anular_prescripcion(uuid, text)
to authenticated;

comment on column public.tratamientos.estado is
  'historico: registro previo sin prescripción · prescrito: por agrónomo asignado (catálogo SAG vigente) · aplicado: registrado por el dueño · anulado.';
