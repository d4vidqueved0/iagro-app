-- Fase 8 · Sincronización de descarga incremental (SPEC §2 "Sincronización de descarga").
--
-- PostgREST entrega `geography`/`geometry` como EWKB hexadecimal, que la app no interpreta.
-- Estas RPC devuelven cada fila como JSON con el formato de la réplica SQLite (`lat`/`lng`,
-- `geometria_geojson`) y paginan por (cursor, id), donde el cursor es `updated_at` o, en las
-- tablas inmutables (fotografías, predicciones), `created_at`.
--
-- SECURITY INVOKER: RLS se aplica con el JWT del usuario; solo devuelven lo que el usuario ya
-- puede leer (dueño o profesional asignado activo y aceptado).

create function public.descargar_cambios(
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
    return query
    select s.updated_at, s.id, to_jsonb(s)
    from public.siembras s
    where s.predio_id = p_predio_id and (s.updated_at, s.id) > (v_desde, v_desde_id)
    order by s.updated_at, s.id limit v_limite;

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
      to_jsonb(pp) || jsonb_build_object('nombre_visible', pf.nombre_visible)
    from public.predio_profesionales pp
    left join public.perfiles pf on pf.usuario_id = pp.usuario_id
    where pp.predio_id = p_predio_id and (pp.updated_at, pp.id) > (v_desde, v_desde_id)
    order by pp.updated_at, pp.id limit v_limite;

  else
    raise exception 'Tabla no descargable: %', p_tabla using errcode = '22023';
  end case;
end;
$$;

-- Identificadores vigentes, para reconciliar borrados remotos. Con p_tabla = 'predios' y
-- p_predio_id nulo devuelve todos los predios visibles (propios y asignados).
create function public.descargar_ids(p_tabla text, p_predio_id uuid default null)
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
    return query select s.id from public.siembras s where s.predio_id = p_predio_id;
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

revoke all on function
  public.descargar_cambios(text, uuid, timestamptz, uuid, integer),
  public.descargar_ids(text, uuid)
from public, anon;

grant execute on function
  public.descargar_cambios(text, uuid, timestamptz, uuid, integer),
  public.descargar_ids(text, uuid)
to authenticated;
