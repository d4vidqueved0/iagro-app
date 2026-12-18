-- IAgro · Rol `admin`, aprobación de solicitudes de agrónomo y fin del rol `tecnico`
-- (SPEC §2.8–2.9, CLAUDE.md §5.8)
--
-- - `perfiles.rol` admite 'agricultor' | 'agronomo' | 'admin'. El rol sigue sin poder cambiarse
--   por UPDATE directo (el privilegio por columna de `authenticated` es solo nombre_visible y
--   telefono). El rol 'agronomo' lo otorga un admin con `resolver_solicitud_agronomo` (o
--   service_role); el primer admin lo asigna service_role (supabase/snippets/asignar_admin.sql).
-- - `motivo_rechazo_agronomo`: privado, lo lee el propio usuario con `mi_perfil()`.
-- - `predio_profesionales.rol_en_predio` queda solo en 'agronomo' y `invitar_profesional` pierde
--   el parámetro de rol (las filas 'tecnico' pasan a 'agronomo').

-- ---------------------------------------------------------------------------
-- perfiles: rol admin y motivo de rechazo
-- ---------------------------------------------------------------------------
alter table public.perfiles drop constraint perfiles_rol_check;
alter table public.perfiles
  add constraint perfiles_rol_check check (rol in ('agricultor', 'agronomo', 'admin'));

alter table public.perfiles
  add column motivo_rechazo_agronomo text
    check (motivo_rechazo_agronomo is null
           or char_length(btrim(motivo_rechazo_agronomo)) between 1 and 500);

-- ---------------------------------------------------------------------------
-- predio_profesionales: solo 'agronomo'
-- ---------------------------------------------------------------------------
update public.predio_profesionales set rol_en_predio = 'agronomo' where rol_en_predio = 'tecnico';
alter table public.predio_profesionales drop constraint predio_profesionales_rol_en_predio_check;
alter table public.predio_profesionales
  add constraint predio_profesionales_rol_en_predio_check check (rol_en_predio = 'agronomo');

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
create function private.es_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles pf
    where pf.usuario_id = (select auth.uid()) and pf.rol = 'admin'
  );
$$;

revoke all on function private.es_admin() from public, anon;
grant execute on function private.es_admin() to authenticated, service_role;

-- Solicitudes de agrónomo pendientes, con el correo de auth.users (solo admin).
create function public.listar_solicitudes_agronomos()
returns table (
  usuario_id            uuid,
  email                 text,
  nombre_visible        text,
  telefono              text,
  registro_profesional  text,
  solicitud_agronomo_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede revisar las solicitudes' using errcode = '42501';
  end if;

  return query
  select pf.usuario_id, u.email::text, pf.nombre_visible, pf.telefono, pf.registro_profesional,
         pf.solicitud_agronomo_at
  from public.perfiles pf
  join auth.users u on u.id = pf.usuario_id
  where pf.estado_solicitud_agronomo = 'pendiente'
  order by pf.solicitud_agronomo_at nulls last, pf.usuario_id;
end;
$$;

-- Aprueba o rechaza una solicitud pendiente (solo admin). Solo actúa sobre un agricultor con la
-- solicitud en 'pendiente': no degrada a otro admin ni resuelve dos veces.
create function public.resolver_solicitud_agronomo(
  p_usuario_id uuid,
  p_aprobar boolean,
  p_motivo text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_estado text;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  if not private.es_admin() then
    raise exception 'Solo un administrador puede resolver las solicitudes' using errcode = '42501';
  end if;
  if p_usuario_id is null or p_aprobar is null then
    raise exception 'Faltan datos para resolver la solicitud' using errcode = '22023';
  end if;
  if v_motivo is not null and char_length(v_motivo) > 500 then
    raise exception 'El motivo admite hasta 500 caracteres' using errcode = '22023';
  end if;

  select pf.rol, pf.estado_solicitud_agronomo into v_rol, v_estado
  from public.perfiles pf where pf.usuario_id = p_usuario_id
  for update;

  if v_rol is null then
    raise exception 'Solicitud no encontrada' using errcode = 'P0002';
  end if;
  if v_rol <> 'agricultor' or v_estado <> 'pendiente' then
    raise exception 'La solicitud ya fue resuelta' using errcode = 'RY409';
  end if;

  if p_aprobar then
    update public.perfiles
    set rol = 'agronomo',
        estado_solicitud_agronomo = 'aprobada',
        motivo_rechazo_agronomo = null
    where usuario_id = p_usuario_id;
  else
    update public.perfiles
    set rol = 'agricultor',
        estado_solicitud_agronomo = 'rechazada',
        motivo_rechazo_agronomo = v_motivo
    where usuario_id = p_usuario_id;
  end if;
end;
$$;

revoke all on function public.listar_solicitudes_agronomos(),
  public.resolver_solicitud_agronomo(uuid, boolean, text)
from public, anon;
grant execute on function public.listar_solicitudes_agronomos(),
  public.resolver_solicitud_agronomo(uuid, boolean, text)
to authenticated;

-- ---------------------------------------------------------------------------
-- Perfil propio: agrega el motivo de rechazo (cambia el tipo de retorno: DROP + CREATE).
-- ---------------------------------------------------------------------------
drop function public.mi_perfil();

create function public.mi_perfil()
returns table (
  usuario_id uuid,
  rol text,
  nombre_visible text,
  telefono text,
  estado_solicitud_agronomo text,
  registro_profesional text,
  solicitud_agronomo_at timestamptz,
  motivo_rechazo_agronomo text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select pf.usuario_id, pf.rol, pf.nombre_visible, pf.telefono, pf.estado_solicitud_agronomo,
         pf.registro_profesional, pf.solicitud_agronomo_at, pf.motivo_rechazo_agronomo, pf.updated_at
  from public.perfiles pf
  where pf.usuario_id = (select auth.uid());
$$;

revoke all on function public.mi_perfil() from public, anon;
grant execute on function public.mi_perfil() to authenticated;

-- ---------------------------------------------------------------------------
-- Solicitud: al volver a postular se limpia el motivo del rechazo anterior.
-- ---------------------------------------------------------------------------
create or replace function public.solicitar_rol_agronomo(p_registro_profesional text, p_telefono text)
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
    raise exception 'Tu cuenta ya tiene un perfil profesional' using errcode = '22023';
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
      solicitud_agronomo_at = now(),
      motivo_rechazo_agronomo = null
  where usuario_id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitación: siempre como 'agronomo' (sin parámetro de rol). Misma respuesta neutra.
-- ---------------------------------------------------------------------------
drop function public.invitar_profesional(uuid, text, text);

create function public.invitar_profesional(p_predio_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invitado uuid;
begin
  if v_uid is null or not private.es_dueno_predio(p_predio_id) then
    raise exception 'Solo el dueño del predio puede invitar profesionales' using errcode = '42501';
  end if;
  if p_email is null or char_length(btrim(p_email)) not between 3 and 320 then
    raise exception 'Correo inválido' using errcode = '22023';
  end if;

  select u.id into v_invitado
  from auth.users u
  join public.perfiles pf on pf.usuario_id = u.id
  where lower(u.email) = lower(btrim(p_email))
    and pf.rol = 'agronomo'
    and u.id <> v_uid
  limit 1;

  if v_invitado is null then
    return;
  end if;

  insert into public.predio_profesionales (predio_id, usuario_id, rol_en_predio, invitado_por)
  values (p_predio_id, v_invitado, 'agronomo', v_uid)
  on conflict (predio_id, usuario_id) do update
    set rol_en_predio  = 'agronomo',
        invitado_por   = excluded.invitado_por,
        -- Una asignación vigente conserva su aceptación; una inactiva vuelve a quedar pendiente.
        invitado_at    = case when public.predio_profesionales.activo
                                and public.predio_profesionales.aceptado_at is not null
                              then public.predio_profesionales.invitado_at else now() end,
        aceptado_at    = case when public.predio_profesionales.activo
                              then public.predio_profesionales.aceptado_at else null end,
        activo         = true,
        desactivado_at = null;
end;
$$;

revoke all on function public.invitar_profesional(uuid, text) from public, anon;
grant execute on function public.invitar_profesional(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Comentarios
-- ---------------------------------------------------------------------------
comment on table public.perfiles is
  'Rol global del usuario (agricultor | agronomo | admin). Nadie cambia su rol por UPDATE: el rol '
  'agronomo lo otorga un admin con resolver_solicitud_agronomo (o service_role); el admin, solo '
  'service_role (CLAUDE.md §5.8).';
comment on column public.perfiles.estado_solicitud_agronomo is
  'ninguna | pendiente | aprobada | rechazada. solicitar_rol_agronomo (→ pendiente) y '
  'resolver_solicitud_agronomo (admin: → aprobada | rechazada).';
comment on column public.perfiles.motivo_rechazo_agronomo is
  'Motivo opcional del rechazo de la solicitud de agrónomo. Privado: el propio usuario (mi_perfil).';
comment on column public.predio_profesionales.rol_en_predio is
  'Siempre agronomo (el rol tecnico se eliminó en 20261126000001).';
