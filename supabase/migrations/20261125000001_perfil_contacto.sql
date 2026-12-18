-- IAgro · Datos de contacto del perfil y solicitud del rol agrónomo (SPEC §2.8, CLAUDE.md §5.8)
--
-- - `perfiles` agrega `telefono`, `estado_solicitud_agronomo`, `registro_profesional` y
--   `solicitud_agronomo_at`. El alta (`private.crear_perfil`, el trigger de auth.users) toma
--   `nombre_visible` y `telefono` de `raw_user_meta_data`.
-- - §5.8 intacta: nadie cambia `perfiles.rol` (solo service_role). La RPC
--   `solicitar_rol_agronomo` solo deja la solicitud en 'pendiente'; un administrador la aprueba
--   con service_role (ver supabase/snippets/aprobar_agronomo.sql).
-- - Privacidad por columna: RLS filtra filas, no columnas. `telefono` y `registro_profesional`
--   dejan de ser legibles directamente por `authenticated`:
--     · el propio usuario lee su fila completa con `mi_perfil()`;
--     · `telefono` llega al dueño o al profesional solo si comparten un predio con asignación
--       activa y aceptada (`private.contacto_visible`), vía `descargar_cambios`;
--     · `registro_profesional` solo lo ve el propio usuario (y service_role).

-- ---------------------------------------------------------------------------
-- Columnas
-- ---------------------------------------------------------------------------
alter table public.perfiles
  add column telefono text
    check (telefono is null or (
      telefono ~ '^\+?[0-9 ()-]{8,20}$'
      and char_length(regexp_replace(telefono, '[^0-9]', '', 'g')) between 8 and 15)),
  add column estado_solicitud_agronomo text not null default 'ninguna'
    check (estado_solicitud_agronomo in ('ninguna', 'pendiente', 'aprobada', 'rechazada')),
  add column registro_profesional text
    check (registro_profesional is null or char_length(btrim(registro_profesional)) between 3 and 80),
  add column solicitud_agronomo_at timestamptz;

-- Teléfono normalizado: sin espacios sobrantes; vacío → null. Lo usan el alta y la solicitud.
create function private.normalizar_telefono(p_telefono text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(btrim(coalesce(p_telefono, '')), '\s+', ' ', 'g'), '');
$$;

create function private.telefono_valido(p_telefono text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_telefono ~ '^\+?[0-9 ()-]{8,20}$'
    and char_length(regexp_replace(p_telefono, '[^0-9]', '', 'g')) between 8 and 15;
$$;

-- ---------------------------------------------------------------------------
-- Alta del perfil con nombre y teléfono del registro. Un dato inválido se descarta (el alta de
-- la cuenta nunca falla por el perfil).
-- ---------------------------------------------------------------------------
create or replace function private.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nombre text := btrim(coalesce(new.raw_user_meta_data ->> 'nombre_visible', ''));
  v_telefono text := private.normalizar_telefono(new.raw_user_meta_data ->> 'telefono');
begin
  if char_length(v_nombre) not between 1 and 120 then
    v_nombre := null;
  end if;
  if v_telefono is not null and not private.telefono_valido(v_telefono) then
    v_telefono := null;
  end if;
  insert into public.perfiles (usuario_id, nombre_visible, telefono)
  values (new.id, v_nombre, v_telefono)
  on conflict (usuario_id) do nothing;
  return new;
end;
$$;

revoke all on function private.crear_perfil() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Privilegios por columna
-- ---------------------------------------------------------------------------
revoke select, update on table public.perfiles from authenticated;
grant select (usuario_id, rol, nombre_visible, estado_solicitud_agronomo, created_at, updated_at)
  on table public.perfiles to authenticated;
-- `rol`, `estado_solicitud_agronomo` y `registro_profesional` no son editables por el usuario.
grant update (nombre_visible, telefono) on table public.perfiles to authenticated;

-- ---------------------------------------------------------------------------
-- Relación de contacto: el propio usuario, o dueño ↔ profesional con asignación activa y
-- aceptada en algún predio (en ambos sentidos).
-- ---------------------------------------------------------------------------
create function private.contacto_visible(p_usuario_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_usuario_id = (select auth.uid())
    or exists (
      select 1
      from public.predio_profesionales pp
      join public.predios p on p.id = pp.predio_id
      where pp.activo and pp.aceptado_at is not null
        and (
          (p.user_id = (select auth.uid()) and pp.usuario_id = p_usuario_id)
          or (pp.usuario_id = (select auth.uid()) and p.user_id = p_usuario_id)
        )
    )
  );
$$;

create function private.telefono_de(p_usuario_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pf.telefono from public.perfiles pf
  where pf.usuario_id = p_usuario_id and private.contacto_visible(p_usuario_id);
$$;

revoke all on function private.normalizar_telefono(text), private.telefono_valido(text),
  private.contacto_visible(uuid), private.telefono_de(uuid)
from public, anon;
grant execute on function private.normalizar_telefono(text), private.telefono_valido(text),
  private.contacto_visible(uuid), private.telefono_de(uuid)
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Perfil propio completo (incluye columnas privadas).
-- ---------------------------------------------------------------------------
create function public.mi_perfil()
returns table (
  usuario_id uuid,
  rol text,
  nombre_visible text,
  telefono text,
  estado_solicitud_agronomo text,
  registro_profesional text,
  solicitud_agronomo_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select pf.usuario_id, pf.rol, pf.nombre_visible, pf.telefono, pf.estado_solicitud_agronomo,
         pf.registro_profesional, pf.solicitud_agronomo_at, pf.updated_at
  from public.perfiles pf
  where pf.usuario_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Solicitud del rol agrónomo. No toca `rol`: solo deja la solicitud en revisión.
-- ---------------------------------------------------------------------------
create function public.solicitar_rol_agronomo(p_registro_profesional text, p_telefono text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rol text;
  v_estado text;
  v_registro text := btrim(coalesce(p_registro_profesional, ''));
  v_telefono text := private.normalizar_telefono(p_telefono);
begin
  if v_uid is null then
    raise exception 'Inicia sesión para enviar la solicitud' using errcode = '42501';
  end if;

  select pf.rol, pf.estado_solicitud_agronomo into v_rol, v_estado
  from public.perfiles pf where pf.usuario_id = v_uid
  for update;

  if v_rol is null then
    raise exception 'Perfil no encontrado' using errcode = 'P0002';
  end if;
  if v_rol <> 'agricultor' then
    raise exception 'Tu cuenta ya tiene el perfil de agrónomo' using errcode = '22023';
  end if;
  if v_estado not in ('ninguna', 'rechazada') then
    raise exception 'Ya tienes una solicitud en revisión' using errcode = '22023';
  end if;
  if char_length(v_registro) not between 3 and 80 then
    raise exception 'Indica tu N° de registro profesional o institución (3 a 80 caracteres)'
      using errcode = '22023';
  end if;
  if v_telefono is null or not private.telefono_valido(v_telefono) then
    raise exception 'Indica un teléfono de contacto válido' using errcode = '22023';
  end if;

  update public.perfiles
  set registro_profesional = v_registro,
      telefono = v_telefono,
      estado_solicitud_agronomo = 'pendiente',
      solicitud_agronomo_at = now()
  where usuario_id = v_uid;
end;
$$;

revoke all on function public.mi_perfil(), public.solicitar_rol_agronomo(text, text) from public, anon;
grant execute on function public.mi_perfil(), public.solicitar_rol_agronomo(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Descarga: `predio_profesionales` agrega el teléfono del profesional solo con la asignación
-- activa y aceptada. El resto del cuerpo es idéntico a 20261123000005_descarga.sql.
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

comment on column public.perfiles.telefono is
  'Contacto. Lo leen el propio usuario (mi_perfil) y quienes comparten un predio con asignación activa y aceptada (descargar_cambios).';
comment on column public.perfiles.registro_profesional is
  'N° de registro profesional o institución. Privado: solo el propio usuario (mi_perfil) y service_role.';
comment on column public.perfiles.estado_solicitud_agronomo is
  'ninguna | pendiente | aprobada | rechazada. Lo escribe solicitar_rol_agronomo (→ pendiente) y service_role.';
