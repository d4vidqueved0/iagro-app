-- Límite del predio (obligatorio) separado de las subparcelas.
--
-- El predio deja de representarse con una subparcela «Predio completo»: tiene su propio LÍMITE,
-- un polígono neutro (sin estado del cultivo) que delimita el campo. Las subparcelas, que son la
-- unidad de cultivo, van DENTRO del límite y siguen sin poder superponerse entre sí.
--
-- - `predios.limite` es obligatorio. La app no está en producción: los predios existentes se
--   borran antes de aplicar esta migración (si queda alguno, el NOT NULL falla y no cambia nada).
-- - `predios.ubicacion` se mantiene (la usa la alerta de roya cercana) y la calcula el servidor
--   como el centroide del límite: lo que envíe el cliente se ignora.
-- - `superficie_ha` (declarada) queda opcional: solo sirve para la forma inicial del límite.
--   `predios_resumen.superficie_limite_ha` es el área real del predio.
-- - Una subparcela debe quedar cubierta por el límite (tolerancia de 1 m), y el límite no puede
--   achicarse dejando fuera una subparcela existente.

-- ---------------------------------------------------------------------------
-- Columna y ubicación derivada
-- ---------------------------------------------------------------------------
alter table public.predios
  add column limite extensions.geometry(Polygon, 4326) not null;

alter table public.predios
  add constraint predios_limite_valido check (extensions.st_isvalid(limite));

create index predios_limite_gix on public.predios using gist (limite);

create function private.ubicacion_desde_limite()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.ubicacion := extensions.st_centroid(new.limite)::extensions.geography;
  return new;
end;
$$;

revoke all on function private.ubicacion_desde_limite() from public, anon, authenticated;

create trigger predios_ubicacion_desde_limite
  before insert or update on public.predios
  for each row execute function private.ubicacion_desde_limite();

-- ---------------------------------------------------------------------------
-- Subparcelas dentro del límite
-- ---------------------------------------------------------------------------
create function private.validar_subparcela_en_limite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite extensions.geometry;
begin
  select p.limite into v_limite from public.predios p where p.id = new.predio_id;
  if v_limite is not null and not extensions.st_coveredby(
       new.geometria,
       extensions.st_buffer(v_limite::extensions.geography, 1)::extensions.geometry) then
    raise exception 'La subparcela se sale del límite del predio'
      using errcode = '23514', hint = 'Muévela o achícala para que quede dentro del límite.';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_subparcela_en_limite() from public, anon, authenticated;

create trigger subparcelas_validar_en_limite
  before insert or update of geometria, predio_id on public.subparcelas
  for each row execute function private.validar_subparcela_en_limite();

create function private.validar_limite_contiene_subparcelas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fuera text;
begin
  select s.nombre into v_fuera
  from public.subparcelas s
  where s.predio_id = new.id
    and not extensions.st_coveredby(
      s.geometria,
      extensions.st_buffer(new.limite::extensions.geography, 1)::extensions.geometry)
  limit 1;
  if v_fuera is not null then
    raise exception 'El límite deja fuera la subparcela «%»', v_fuera
      using errcode = '23514', hint = 'Amplía el límite o ajusta primero la subparcela.';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_limite_contiene_subparcelas() from public, anon, authenticated;

create trigger predios_validar_limite
  before update of limite on public.predios
  for each row execute function private.validar_limite_contiene_subparcelas();

-- ---------------------------------------------------------------------------
-- Resumen: área del límite (columna nueva al final; no cambia las existentes)
-- ---------------------------------------------------------------------------
create or replace view public.predios_resumen
with (security_invoker = true)
as
select p.id,
       p.superficie_ha,
       coalesce(sum(sp.area_hectareas), 0)::numeric(12, 4) as superficie_calculada_ha,
       count(sp.id)::integer as n_subparcelas,
       (extensions.st_area(p.limite::extensions.geography) / 10000.0)::numeric(12, 4) as superficie_limite_ha
from public.predios p
left join public.subparcelas sp on sp.predio_id = p.id
group by p.id, p.superficie_ha, p.limite;

-- ---------------------------------------------------------------------------
-- Descarga: cuerpo idéntico a 20261211000001, con `limite_geojson` en predios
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
      (to_jsonb(p) - 'ubicacion' - 'limite') || jsonb_build_object(
        'lat', extensions.st_y(p.ubicacion::extensions.geometry),
        'lng', extensions.st_x(p.ubicacion::extensions.geometry),
        'limite_geojson', extensions.st_asgeojson(p.limite, 9, 0))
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
