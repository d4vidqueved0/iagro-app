-- Alerta de roya amarilla a predios cercanos.
--
-- Un agrónomo asignado que confirma roya amarilla en una observación ACEPTADA avisa a los
-- predios con ubicación dentro de un radio de 1 a 20 km. La alerta es orientativa: pide
-- inspeccionar, no autoriza tratamientos.
--
-- - `alertas_roya`: la emisión. La ve solo el lado de origen (dueño y profesionales del predio).
-- - `alertas_roya_recibidas`: una fila por predio destino, SIN datos de origen (ni predio, ni
--   dueño, ni coordenadas): solo distancia aproximada (km hacia arriba) y fechas.
-- - Nadie escribe estas tablas directamente: solo `emitir_alerta_roya` y `anular_alerta_roya`
--   (FastAPI las llama con el JWT del agrónomo: doble barrera).
-- - Caduca a los 14 días. `descargar_cambios`/`descargar_ids` entregan solo las vigentes, así la
--   app borra por reconciliación las anuladas y las caducadas (sin tombstones).
-- - Si el dictamen deja de ser `aceptada`, las alertas activas de esa observación se anulan.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table public.alertas_roya (
  id               uuid primary key,
  observacion_id   uuid not null references public.observaciones (id) on delete cascade,
  predio_origen_id uuid not null references public.predios (id) on delete cascade,
  emisor_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  radio_km         smallint not null check (radio_km between 1 and 20),
  punto            extensions.geography(Point, 4326) not null,
  predios_avisados integer not null default 0 check (predios_avisados >= 0),
  created_at       timestamptz not null default now(),
  expira_at        timestamptz not null,
  anulada_at       timestamptz,
  updated_at       timestamptz not null default now(),
  constraint alertas_roya_expira_check check (expira_at > created_at)
);

-- Una sola alerta activa por observación.
create unique index alertas_roya_observacion_activa_idx
  on public.alertas_roya (observacion_id) where anulada_at is null;
create index alertas_roya_predio_updated_idx on public.alertas_roya (predio_origen_id, updated_at);

create trigger alertas_roya_set_updated_at before update on public.alertas_roya
  for each row execute function public.set_updated_at();

create table public.alertas_roya_recibidas (
  id                 uuid primary key default gen_random_uuid(),
  alerta_id          uuid not null references public.alertas_roya (id) on delete cascade,
  predio_id          uuid not null references public.predios (id) on delete cascade,
  distancia_km_aprox smallint not null check (distancia_km_aprox between 1 and 20),
  fecha_deteccion    timestamptz not null,
  expira_at          timestamptz not null,
  anulada            boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint alertas_roya_recibidas_unica unique (alerta_id, predio_id)
);

create index alertas_roya_recibidas_predio_updated_idx
  on public.alertas_roya_recibidas (predio_id, updated_at);

create trigger alertas_roya_recibidas_set_updated_at before update on public.alertas_roya_recibidas
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS: solo lectura; la escritura es exclusiva de las RPC SECURITY DEFINER
-- ---------------------------------------------------------------------------
alter table public.alertas_roya enable row level security;
alter table public.alertas_roya_recibidas enable row level security;

revoke all on public.alertas_roya, public.alertas_roya_recibidas from public, anon, authenticated;
grant select on public.alertas_roya, public.alertas_roya_recibidas to authenticated;

create policy alertas_roya_select on public.alertas_roya for select to authenticated
  using ((select private.puede_ver_predio(predio_origen_id)));

create policy alertas_roya_recibidas_select on public.alertas_roya_recibidas for select to authenticated
  using ((select private.puede_ver_predio(predio_id)));

-- ---------------------------------------------------------------------------
-- RPC de emisión
-- ---------------------------------------------------------------------------
create function public.emitir_alerta_roya(
  p_id             uuid,
  p_observacion_id uuid,
  p_radio_km       integer
)
returns table (id uuid, predios_avisados integer, expira_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_obs    public.observaciones;
  v_punto  extensions.geography;
  v_previa public.alertas_roya;
  v_alerta public.alertas_roya;
  v_count  integer;
begin
  if p_id is null then
    raise exception 'Falta el identificador de la alerta' using errcode = '22023';
  end if;

  select * into v_obs from public.observaciones o where o.id = p_observacion_id for update;
  if not found or not private.puede_ver_predio(v_obs.predio_id) then
    raise exception 'Observación no encontrada' using errcode = 'P0002';
  end if;
  if not private.es_profesional_predio(v_obs.predio_id, true) then
    raise exception 'Solo un agrónomo asignado al predio puede emitir la alerta' using errcode = '42501';
  end if;

  -- Idempotencia: el mismo id con los mismos datos devuelve la fila sin cambios.
  select * into v_previa from public.alertas_roya a where a.id = p_id;
  if found then
    if v_previa.observacion_id = p_observacion_id and v_previa.radio_km = p_radio_km
       and v_previa.emisor_id = v_uid then
      return query select v_previa.id, v_previa.predios_avisados, v_previa.expira_at;
      return;
    end if;
    raise exception 'El identificador de la alerta ya existe con otros datos' using errcode = 'RY409';
  end if;

  if p_radio_km is null or p_radio_km < 1 or p_radio_km > 20 then
    raise exception 'El radio debe estar entre 1 y 20 km' using errcode = '22023';
  end if;
  if v_obs.estado_revision <> 'aceptada' then
    raise exception 'Solo se alerta sobre una observación con dictamen aceptada' using errcode = 'RY409';
  end if;
  if exists (select 1 from public.alertas_roya a
             where a.observacion_id = p_observacion_id and a.anulada_at is null) then
    raise exception 'La observación ya tiene una alerta activa' using errcode = 'RY409';
  end if;

  v_punto := coalesce(v_obs.coordenadas,
                      (select p.ubicacion from public.predios p where p.id = v_obs.predio_id));
  if v_punto is null then
    raise exception 'La observación y el predio no tienen ubicación' using errcode = '22023';
  end if;

  insert into public.alertas_roya as a (id, observacion_id, predio_origen_id, emisor_id, radio_km, punto,
                                        created_at, expira_at)
  values (p_id, v_obs.id, v_obs.predio_id, v_uid, p_radio_km, v_punto,
          clock_timestamp(), clock_timestamp() + interval '14 days')
  returning * into v_alerta;

  insert into public.alertas_roya_recibidas (alerta_id, predio_id, distancia_km_aprox, fecha_deteccion, expira_at)
  select v_alerta.id, p.id,
         least(p_radio_km, greatest(1, ceil(extensions.st_distance(p.ubicacion, v_punto) / 1000.0)))::smallint,
         v_alerta.created_at, v_alerta.expira_at
  from public.predios p
  where p.id <> v_obs.predio_id
    and p.ubicacion is not null
    and extensions.st_dwithin(p.ubicacion, v_punto, p_radio_km * 1000.0);
  get diagnostics v_count = row_count;

  update public.alertas_roya a set predios_avisados = v_count where a.id = v_alerta.id
  returning * into v_alerta;

  return query select v_alerta.id, v_alerta.predios_avisados, v_alerta.expira_at;
end;
$$;

revoke all on function public.emitir_alerta_roya(uuid, uuid, integer) from public, anon;
grant execute on function public.emitir_alerta_roya(uuid, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC de anulación (solo el emisor, mientras siga asignado)
-- ---------------------------------------------------------------------------
create function public.anular_alerta_roya(p_id uuid)
returns table (id uuid, anulada_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alerta public.alertas_roya;
begin
  select * into v_alerta from public.alertas_roya a where a.id = p_id for update;
  if not found or not private.puede_ver_predio(v_alerta.predio_origen_id) then
    raise exception 'Alerta no encontrada' using errcode = 'P0002';
  end if;
  if v_alerta.emisor_id <> (select auth.uid())
     or not private.es_profesional_predio(v_alerta.predio_origen_id, true) then
    raise exception 'Solo el agrónomo que emitió la alerta puede anularla' using errcode = '42501';
  end if;

  if v_alerta.anulada_at is null then
    update public.alertas_roya a set anulada_at = clock_timestamp() where a.id = p_id
    returning * into v_alerta;
    update public.alertas_roya_recibidas r set anulada = true where r.alerta_id = p_id;
  end if;

  return query select v_alerta.id, v_alerta.anulada_at;
end;
$$;

revoke all on function public.anular_alerta_roya(uuid) from public, anon;
grant execute on function public.anular_alerta_roya(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Un dictamen que deja de ser `aceptada` anula las alertas activas de la observación
-- ---------------------------------------------------------------------------
create function private.anular_alertas_por_dictamen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.estado_revision = 'aceptada' and new.estado_revision <> 'aceptada' then
    update public.alertas_roya_recibidas r set anulada = true
    where r.alerta_id in (select a.id from public.alertas_roya a
                          where a.observacion_id = new.id and a.anulada_at is null);
    update public.alertas_roya a set anulada_at = clock_timestamp()
    where a.observacion_id = new.id and a.anulada_at is null;
  end if;
  return null;
end;
$$;

revoke all on function private.anular_alertas_por_dictamen() from public, anon, authenticated;

create trigger anular_alertas_por_dictamen
  after update of estado_revision on public.observaciones
  for each row execute function private.anular_alertas_por_dictamen();

-- ---------------------------------------------------------------------------
-- Descarga: cuerpo idéntico a 20261127000001 más las dos tablas nuevas (solo vigentes)
-- ---------------------------------------------------------------------------
create or replace function public.descargar_cambios(
  p_tabla     text,
  p_predio_id uuid,
  p_desde     timestamptz default '-infinity',
  p_desde_id  uuid default '00000000-0000-0000-0000-000000000000',
  p_limite    integer default 200
)
returns table (cursor_at timestamptz, id uuid, fila jsonb)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_limite integer := least(greatest(coalesce(p_limite, 200), 1), 500);
  v_desde timestamptz := coalesce(p_desde, '-infinity');
  v_desde_id uuid := coalesce(p_desde_id, '00000000-0000-0000-0000-000000000000');
begin
  if p_predio_id is null then
    raise exception 'Falta el predio' using errcode = '22023';
  end if;

  case p_tabla
  when 'predios' then
    return query
    select p.updated_at, p.id,
      (to_jsonb(p) - 'ubicacion') || jsonb_build_object(
        'lat', extensions.st_y(p.ubicacion::extensions.geometry),
        'lng', extensions.st_x(p.ubicacion::extensions.geometry))
    from public.predios p
    where p.id = p_predio_id and (p.updated_at, p.id) > (v_desde, v_desde_id)
    order by p.updated_at, p.id limit v_limite;

  when 'subparcelas' then
    return query
    select s.updated_at, s.id,
      (to_jsonb(s) - 'geometria') || jsonb_build_object(
        'geometria_geojson', extensions.st_asgeojson(s.geometria, 9, 0))
    from public.subparcelas s
    where s.predio_id = p_predio_id and (s.updated_at, s.id) > (v_desde, v_desde_id)
    order by s.updated_at, s.id limit v_limite;

  when 'siembras' then
    return;  -- tabla retirada: una app antigua recibe vacío

  when 'observaciones' then
    return query
    select o.updated_at, o.id,
      (to_jsonb(o) - 'coordenadas') || jsonb_build_object(
        'lat', extensions.st_y(o.coordenadas::extensions.geometry),
        'lng', extensions.st_x(o.coordenadas::extensions.geometry))
    from public.observaciones o
    where o.predio_id = p_predio_id and (o.updated_at, o.id) > (v_desde, v_desde_id)
    order by o.updated_at, o.id limit v_limite;

  when 'fotografias' then
    return query
    select f.created_at, f.id, to_jsonb(f)
    from public.fotografias f
    join public.observaciones o on o.id = f.observacion_id
    where o.predio_id = p_predio_id and (f.created_at, f.id) > (v_desde, v_desde_id)
    order by f.created_at, f.id limit v_limite;

  when 'predicciones_ia' then
    return query
    select pr.created_at, pr.id, to_jsonb(pr)
    from public.predicciones_ia pr
    join public.fotografias f on f.id = pr.fotografia_id
    join public.observaciones o on o.id = f.observacion_id
    where o.predio_id = p_predio_id and (pr.created_at, pr.id) > (v_desde, v_desde_id)
    order by pr.created_at, pr.id limit v_limite;

  when 'tratamientos' then
    return query
    select t.updated_at, t.id, to_jsonb(t)
    from public.tratamientos t
    where t.predio_id = p_predio_id and (t.updated_at, t.id) > (v_desde, v_desde_id)
    order by t.updated_at, t.id limit v_limite;

  when 'predio_profesionales' then
    return query
    select pp.updated_at, pp.id,
      to_jsonb(pp) || jsonb_build_object(
        'nombre_visible', pf.nombre_visible,
        'telefono', case when pp.activo and pp.aceptado_at is not null
                         then private.telefono_de(pp.usuario_id) end)
    from public.predio_profesionales pp
    left join public.perfiles pf on pf.usuario_id = pp.usuario_id
    where pp.predio_id = p_predio_id and (pp.updated_at, pp.id) > (v_desde, v_desde_id)
    order by pp.updated_at, pp.id limit v_limite;

  when 'alertas_roya' then
    -- Lado de origen: sin el punto (la app no lo necesita).
    return query
    select a.updated_at, a.id,
      jsonb_build_object(
        'id', a.id, 'observacion_id', a.observacion_id, 'predio_id', a.predio_origen_id,
        'emisor_id', a.emisor_id, 'radio_km', a.radio_km, 'predios_avisados', a.predios_avisados,
        'created_at', a.created_at, 'expira_at', a.expira_at, 'updated_at', a.updated_at)
    from public.alertas_roya a
    where a.predio_origen_id = p_predio_id and a.anulada_at is null and a.expira_at > now()
      and (a.updated_at, a.id) > (v_desde, v_desde_id)
    order by a.updated_at, a.id limit v_limite;

  when 'alertas_roya_recibidas' then
    -- Lado de destino: nunca el predio, el dueño ni la ubicación de origen.
    return query
    select r.updated_at, r.id,
      jsonb_build_object(
        'id', r.id, 'predio_id', r.predio_id, 'distancia_km_aprox', r.distancia_km_aprox,
        'fecha_deteccion', r.fecha_deteccion, 'expira_at', r.expira_at, 'updated_at', r.updated_at)
    from public.alertas_roya_recibidas r
    where r.predio_id = p_predio_id and not r.anulada and r.expira_at > now()
      and (r.updated_at, r.id) > (v_desde, v_desde_id)
    order by r.updated_at, r.id limit v_limite;

  else
    raise exception 'Tabla no descargable: %', p_tabla using errcode = '22023';
  end case;
end;
$$;

create or replace function public.descargar_ids(p_tabla text, p_predio_id uuid default null)
returns setof uuid
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if p_tabla = 'predios' then
    return query select p.id from public.predios p
      where p_predio_id is null or p.id = p_predio_id;
    return;
  end if;
  if p_predio_id is null then
    raise exception 'Falta el predio' using errcode = '22023';
  end if;

  case p_tabla
  when 'subparcelas' then
    return query select s.id from public.subparcelas s where s.predio_id = p_predio_id;
  when 'siembras' then
    return;  -- tabla retirada: la app antigua borra sus siembras locales
  when 'observaciones' then
    return query select o.id from public.observaciones o where o.predio_id = p_predio_id;
  when 'fotografias' then
    return query select f.id from public.fotografias f
      join public.observaciones o on o.id = f.observacion_id where o.predio_id = p_predio_id;
  when 'predicciones_ia' then
    return query select pr.id from public.predicciones_ia pr
      join public.fotografias f on f.id = pr.fotografia_id
      join public.observaciones o on o.id = f.observacion_id where o.predio_id = p_predio_id;
  when 'tratamientos' then
    return query select t.id from public.tratamientos t where t.predio_id = p_predio_id;
  when 'predio_profesionales' then
    return query select pp.id from public.predio_profesionales pp where pp.predio_id = p_predio_id;
  when 'alertas_roya' then
    return query select a.id from public.alertas_roya a
      where a.predio_origen_id = p_predio_id and a.anulada_at is null and a.expira_at > now();
  when 'alertas_roya_recibidas' then
    return query select r.id from public.alertas_roya_recibidas r
      where r.predio_id = p_predio_id and not r.anulada and r.expira_at > now();
  else
    raise exception 'Tabla no descargable: %', p_tabla using errcode = '22023';
  end case;
end;
$$;

comment on table public.alertas_roya is
  'Alerta de roya amarilla emitida por un agrónomo asignado sobre una observación aceptada. Solo la ve el lado de origen.';
comment on table public.alertas_roya_recibidas is
  'Copia por predio destino dentro del radio: solo distancia aproximada (km hacia arriba) y fechas, sin datos de origen.';
