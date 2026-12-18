-- IAgro · El cultivo vive en `subparcelas` (absorbe `siembras`), variedad fija en observaciones,
-- vínculo territorial de tratamientos y retiro de `siembras` (SPEC §2, CLAUDE.md §5.3 y §5.8)
--
-- - `subparcelas` agrega `fecha_siembra` y `variedad_trigo` pasa a ser obligatoria (backfill
--   desde la siembra más reciente del predio o 'sin_especificar').
-- - `observaciones.variedad_trigo_snap`: copia fija de la variedad al capturar (obligatoria). La
--   completa el trigger `derivar_variedad_observacion` desde la subparcela si llega vacía.
-- - `tratamientos.subparcela_id` (FK compuesta, SET NULL al borrar la subparcela) lo copia
--   `prescribir_tratamiento` desde la observación. `ingrediente_activo` pasa a llamarse
--   `ingrediente_activo_snap` (copia fija del catálogo). `producto` y `dosis` ya no se duplican en
--   las prescripciones: `producto` es obligatorio solo en los `historico`.
-- - Vistas `tratamientos_v` (`producto_mostrado`) y `predios_resumen` (superficie calculada), con
--   `security_invoker` para que rija la RLS.
-- - Se eliminan `observaciones.siembra_id` y la tabla `siembras`. `descargar_cambios` y
--   `descargar_ids` responden vacío a 'siembras' para que una app antigua reconcilie (borre) sus
--   siembras locales en vez de fallar.

-- ---------------------------------------------------------------------------
-- subparcelas: fecha de siembra y variedad obligatoria
-- ---------------------------------------------------------------------------
alter table public.subparcelas add column fecha_siembra date;

with ultima as (
  select distinct on (s.predio_id) s.predio_id, nullif(btrim(s.variedad), '') as variedad,
         s.fecha_siembra
  from public.siembras s
  order by s.predio_id, s.fecha_siembra desc nulls last, s.created_at desc
)
update public.subparcelas sp
set variedad_trigo = coalesce(nullif(btrim(sp.variedad_trigo), ''), u.variedad, 'sin_especificar'),
    fecha_siembra = coalesce(sp.fecha_siembra, u.fecha_siembra)
from public.subparcelas sp2
left join ultima u on u.predio_id = sp2.predio_id
where sp2.id = sp.id;

alter table public.subparcelas drop constraint subparcelas_variedad_trigo_check;
alter table public.subparcelas alter column variedad_trigo set not null;
alter table public.subparcelas
  add constraint subparcelas_variedad_trigo_check
  check (char_length(btrim(variedad_trigo)) between 1 and 120);

-- ---------------------------------------------------------------------------
-- observaciones: copia fija de la variedad
-- ---------------------------------------------------------------------------
alter table public.observaciones add column variedad_trigo_snap text;

update public.observaciones o
set variedad_trigo_snap = coalesce(
  (select sp.variedad_trigo from public.subparcelas sp where sp.id = o.subparcela_id),
  (select nullif(btrim(s.variedad), '') from public.siembras s where s.id = o.siembra_id),
  'sin_especificar');

alter table public.observaciones alter column variedad_trigo_snap set not null;
alter table public.observaciones
  add constraint observaciones_variedad_trigo_snap_check
  check (char_length(btrim(variedad_trigo_snap)) between 1 and 120);

create function private.derivar_variedad_observacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.subparcela_id is not null and nullif(btrim(coalesce(new.variedad_trigo_snap, '')), '') is null then
    select sp.variedad_trigo into new.variedad_trigo_snap
    from public.subparcelas sp
    where sp.id = new.subparcela_id and sp.predio_id = new.predio_id;
  end if;
  return new;
end;
$$;

revoke all on function private.derivar_variedad_observacion() from public, anon, authenticated;

-- El nombre lo ordena antes de `observaciones_a_proteger_revision` y del resto.
create trigger derivar_variedad_observacion
  before insert or update on public.observaciones
  for each row execute function private.derivar_variedad_observacion();

-- ---------------------------------------------------------------------------
-- tratamientos: subparcela, copia fija del ingrediente y sin duplicar producto/dosis
-- ---------------------------------------------------------------------------
alter table public.tratamientos add column subparcela_id uuid;
alter table public.tratamientos rename column ingrediente_activo to ingrediente_activo_snap;
alter table public.tratamientos alter column producto drop not null;

-- El trigger de protección rechaza cambios en prescripciones: el backfill es de la migración.
alter table public.tratamientos disable trigger tratamientos_a_proteger;

update public.tratamientos t
set subparcela_id = o.subparcela_id
from public.observaciones o
where o.id = t.observacion_id and o.predio_id = t.predio_id and o.subparcela_id is not null;

update public.tratamientos
set producto = null, dosis = null
where estado <> 'historico';

alter table public.tratamientos enable trigger tratamientos_a_proteger;

alter table public.tratamientos
  add constraint tratamientos_subparcela_mismo_predio_fkey
  foreign key (subparcela_id, predio_id) references public.subparcelas (id, predio_id)
  on delete set null (subparcela_id);
create index tratamientos_subparcela_id_idx on public.tratamientos (subparcela_id);

alter table public.tratamientos
  add constraint tratamientos_producto_historico
  check (estado <> 'historico' or producto is not null);

-- Protección: igual que en 20261123000004, más `subparcela_id` e `ingrediente_activo_snap` como
-- columnas del RPC y la acción `ON DELETE SET NULL (subparcela_id)` permitida.
create or replace function private.proteger_tratamiento()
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
    v_esperado.subparcela_id := new.subparcela_id;
    v_esperado.fecha_fin_carencia := new.fecha_fin_carencia;  -- generada: nula en BEFORE
    v_esperado.updated_at := new.updated_at;
    if (new.observacion_id is null or new.observacion_id is not distinct from old.observacion_id)
       and (new.subparcela_id is null or new.subparcela_id is not distinct from old.subparcela_id)
       and new is not distinct from v_esperado then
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

-- prescribir_tratamiento: misma firma y validaciones que en 20261123000004; copia la subparcela
-- de la observación y ya no duplica `producto` ni `dosis` (están en la copia fija).
create or replace function public.prescribir_tratamiento(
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
    id, predio_id, observacion_id, subparcela_id, producto, ingrediente_activo_snap, dosis,
    fecha_aplicacion, notas,
    estado, agronomo_id, plaguicida_sag_id, fecha_prescripcion, dosis_prescrita,
    numero_registro_sag_snap, nombre_comercial_snap, dosis_etiqueta_snap,
    periodo_carencia_dias_snap, tiempo_reingreso_horas_snap
  ) values (
    p_id, v_obs.predio_id, v_obs.id, v_obs.subparcela_id, null, v_prod.ingrediente_activo, null,
    null, v_notas,
    'prescrito', v_uid, v_prod.id, now(), v_dosis,
    v_prod.numero_registro_sag, v_prod.nombre_comercial, v_prod.dosis_etiqueta,
    v_prod.periodo_carencia_dias, v_prod.tiempo_reingreso_horas
  )
  returning *;
  perform set_config('roya.contexto', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Retiro de siembras
-- ---------------------------------------------------------------------------
alter table public.observaciones drop constraint observaciones_siembra_mismo_predio_fkey;
drop index public.observaciones_siembra_id_idx;
alter table public.observaciones drop column siembra_id;

drop policy siembras_select on public.siembras;
drop policy siembras_insert on public.siembras;
drop policy siembras_update on public.siembras;
drop policy siembras_delete on public.siembras;
drop policy siembras_select_profesional on public.siembras;
drop trigger siembras_set_updated_at on public.siembras;
drop table public.siembras;

-- ---------------------------------------------------------------------------
-- Vistas (security_invoker: aplican la RLS de quien consulta)
-- ---------------------------------------------------------------------------
create view public.tratamientos_v
with (security_invoker = true)
as
select t.*,
       coalesce(t.nombre_comercial_snap, t.producto) as producto_mostrado,
       sp.nombre as subparcela_nombre,
       sp.area_hectareas as subparcela_area_hectareas
from public.tratamientos t
left join public.subparcelas sp on sp.id = t.subparcela_id;

create view public.predios_resumen
with (security_invoker = true)
as
select p.id,
       p.superficie_ha,
       coalesce(sum(sp.area_hectareas), 0)::numeric(12, 4) as superficie_calculada_ha,
       count(sp.id)::integer as n_subparcelas
from public.predios p
left join public.subparcelas sp on sp.predio_id = p.id
group by p.id, p.superficie_ha;

revoke all on public.tratamientos_v, public.predios_resumen from public, anon;
grant select on public.tratamientos_v, public.predios_resumen to authenticated;

-- ---------------------------------------------------------------------------
-- Descarga sin siembras. El resto del cuerpo es idéntico a 20261125000001 (descargar_cambios) y
-- a 20261123000005 (descargar_ids); `to_jsonb` ya entrega las columnas nuevas.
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
  else
    raise exception 'Tabla no descargable: %', p_tabla using errcode = '22023';
  end case;
end;
$$;

-- ---------------------------------------------------------------------------
-- Comentarios
-- ---------------------------------------------------------------------------
comment on column public.subparcelas.variedad_trigo is
  'Variedad de trigo sembrada (obligatoria). ''sin_especificar'' solo en filas migradas sin dato.';
comment on column public.subparcelas.fecha_siembra is
  'Fecha de siembra de la subparcela (opcional). Reemplaza a la tabla siembras.';
comment on column public.observaciones.variedad_trigo_snap is
  'Copia fija de la variedad al capturar. Si llega vacía con subparcela, la completa derivar_variedad_observacion.';
comment on column public.tratamientos.subparcela_id is
  'Subparcela tratada. La copia prescribir_tratamiento desde la observación; SET NULL al borrar la subparcela.';
comment on column public.tratamientos.ingrediente_activo_snap is
  'Copia fija del ingrediente activo del catálogo SAG (en filas historico, el texto del agricultor).';
comment on column public.tratamientos.producto is
  'Producto declarado por el agricultor. Solo en filas historico; en prescripciones se usa nombre_comercial_snap.';
comment on view public.tratamientos_v is
  'Tratamientos con producto_mostrado = coalesce(nombre_comercial_snap, producto) y su subparcela.';
comment on view public.predios_resumen is
  'Superficie declarada y superficie calculada (suma de subparcelas) por predio.';
