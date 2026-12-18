-- Fase 8 · Roles y asignación de profesionales por predio (SPEC §2.8–2.9, CLAUDE.md §5.8)
--
-- - `perfiles.rol` es global ('agricultor' | 'agronomo'). Solo service_role lo cambia: nadie
--   puede declararse agrónomo. El perfil se crea al registrarse el usuario.
-- - `predio_profesionales` la escribe solo el dueño del predio (invitación) y el profesional
--   (aceptar/rechazar/renunciar), siempre mediante RPC SECURITY DEFINER. Se desactiva, no se borra.
-- - Puede dictaminar y prescribir quien tenga perfil 'agronomo', rol_en_predio 'agronomo',
--   asignación activa y aceptada. 'tecnico' es de solo lectura.

-- ---------------------------------------------------------------------------
-- perfiles
-- ---------------------------------------------------------------------------
create table public.perfiles (
  usuario_id     uuid primary key references auth.users (id) on delete cascade,
  rol            text not null default 'agricultor' check (rol in ('agricultor', 'agronomo')),
  nombre_visible text check (nombre_visible is null or char_length(btrim(nombre_visible)) between 1 and 120),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger perfiles_set_updated_at
  before update on public.perfiles
  for each row execute function public.set_updated_at();

create function private.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (usuario_id) values (new.id) on conflict (usuario_id) do nothing;
  return new;
end;
$$;

revoke all on function private.crear_perfil() from public, anon, authenticated;

create trigger auth_users_crear_perfil
  after insert on auth.users
  for each row execute function private.crear_perfil();

-- Usuarios existentes antes de esta migración.
insert into public.perfiles (usuario_id)
select u.id from auth.users u
on conflict (usuario_id) do nothing;

-- ---------------------------------------------------------------------------
-- predio_profesionales
-- Estados: pendiente (activo, aceptado_at nulo) · vigente (activo, aceptado_at) ·
-- inactiva (activo = false: rechazada, desactivada por el dueño o con renuncia).
-- ---------------------------------------------------------------------------
create table public.predio_profesionales (
  id             uuid primary key default gen_random_uuid(),
  predio_id      uuid not null references public.predios (id) on delete cascade,
  usuario_id     uuid not null references auth.users (id) on delete cascade,
  rol_en_predio  text not null default 'agronomo' check (rol_en_predio in ('agronomo', 'tecnico')),
  activo         boolean not null default true,
  invitado_por   uuid not null references auth.users (id) on delete cascade,
  invitado_at    timestamptz not null default now(),
  aceptado_at    timestamptz,
  desactivado_at timestamptz,
  updated_at     timestamptz not null default now(),
  constraint predio_profesionales_unica unique (predio_id, usuario_id),
  constraint predio_profesionales_desactivacion check (activo or desactivado_at is not null)
);

create index predio_profesionales_usuario_idx on public.predio_profesionales (usuario_id) where activo;
create index predio_profesionales_predio_idx on public.predio_profesionales (predio_id);

create trigger predio_profesionales_set_updated_at
  before update on public.predio_profesionales
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Funciones de acceso (SECURITY DEFINER en el esquema privado)
-- ---------------------------------------------------------------------------
create function private.es_profesional_predio(p_predio_id uuid, p_requiere_agronomo boolean default false)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.predio_profesionales pp
    join public.perfiles pf on pf.usuario_id = pp.usuario_id
    where pp.predio_id = p_predio_id
      and pp.usuario_id = (select auth.uid())
      and pp.activo
      and pp.aceptado_at is not null
      and pf.rol = 'agronomo'
      and (not p_requiere_agronomo or pp.rol_en_predio = 'agronomo')
  );
$$;

create function private.puede_ver_predio(p_predio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.es_dueno_predio(p_predio_id) or private.es_profesional_predio(p_predio_id, false);
$$;

create function private.es_profesional_observacion(p_observacion_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.observaciones o
    where o.id = p_observacion_id and private.es_profesional_predio(o.predio_id, false)
  );
$$;

create function private.es_profesional_fotografia(p_fotografia_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.fotografias f
    join public.observaciones o on o.id = f.observacion_id
    where f.id = p_fotografia_id and private.es_profesional_predio(o.predio_id, false)
  );
$$;

-- Rutas de Storage {dueno_id}/{predio_id}/...: el dueño debe ser el del predio.
create function private.es_profesional_ruta(p_dueno_id text, p_predio_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_dueno_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and p_predio_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then exists (
        select 1 from public.predios p
        where p.id = p_predio_id::uuid and p.user_id = p_dueno_id::uuid
          and private.es_profesional_predio(p.id, false)
      )
    else false
  end;
$$;

-- El usuario p_usuario_id es dueño o profesional de algún predio que el usuario actual ve.
create function private.comparte_predio(p_usuario_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.predios p
    where p.user_id = p_usuario_id and private.puede_ver_predio(p.id)
  ) or exists (
    select 1 from public.predio_profesionales pp
    where pp.usuario_id = p_usuario_id and private.puede_ver_predio(pp.predio_id)
  );
$$;

revoke all on function
  private.es_profesional_predio(uuid, boolean), private.puede_ver_predio(uuid),
  private.es_profesional_observacion(uuid), private.es_profesional_fotografia(uuid),
  private.es_profesional_ruta(text, text), private.comparte_predio(uuid)
from public, anon;

grant execute on function
  private.es_profesional_predio(uuid, boolean), private.puede_ver_predio(uuid),
  private.es_profesional_observacion(uuid), private.es_profesional_fotografia(uuid),
  private.es_profesional_ruta(text, text), private.comparte_predio(uuid)
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Privilegios y RLS
-- ---------------------------------------------------------------------------
revoke all on table public.perfiles, public.predio_profesionales from anon, authenticated;
grant select on table public.perfiles, public.predio_profesionales to authenticated;
grant update (nombre_visible) on table public.perfiles to authenticated;

alter table public.perfiles enable row level security;
alter table public.predio_profesionales enable row level security;

create policy perfiles_select on public.perfiles for select to authenticated
  using (usuario_id = (select auth.uid()) or (select private.comparte_predio(usuario_id)));
create policy perfiles_update on public.perfiles for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

create policy predio_profesionales_select on public.predio_profesionales for select to authenticated
  using (usuario_id = (select auth.uid()) or (select private.es_dueno_predio(predio_id)));

-- ---------------------------------------------------------------------------
-- RPC de invitación (requieren conexión; se exponen vía PostgREST)
-- ---------------------------------------------------------------------------

-- Invita a un profesional por correo. La respuesta es la misma exista o no el correo, o
-- aunque el usuario no tenga perfil 'agronomo': no se revela qué cuentas existen.
create function public.invitar_profesional(
  p_predio_id uuid,
  p_email text,
  p_rol_en_predio text default 'agronomo'
)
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
  if p_rol_en_predio is null or p_rol_en_predio not in ('agronomo', 'tecnico') then
    raise exception 'Rol en el predio inválido' using errcode = '22023';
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
  values (p_predio_id, v_invitado, p_rol_en_predio, v_uid)
  on conflict (predio_id, usuario_id) do update
    set rol_en_predio  = excluded.rol_en_predio,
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

-- El profesional acepta o rechaza una invitación pendiente. Repetir la misma respuesta es un no-op.
create function public.responder_invitacion(p_asignacion_id uuid, p_acepta boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_fila public.predio_profesionales;
begin
  select * into v_fila from public.predio_profesionales
  where id = p_asignacion_id and usuario_id = v_uid
  for update;

  if not found then
    raise exception 'Invitación no encontrada' using errcode = 'P0002';
  end if;

  if p_acepta then
    if v_fila.activo and v_fila.aceptado_at is not null then
      return;
    end if;
    if not v_fila.activo then
      raise exception 'La invitación ya no está vigente' using errcode = 'RY409';
    end if;
    update public.predio_profesionales set aceptado_at = now() where id = p_asignacion_id;
  else
    if not v_fila.activo then
      return;
    end if;
    update public.predio_profesionales
    set activo = false, desactivado_at = now()
    where id = p_asignacion_id;
  end if;
end;
$$;

-- Desactiva una asignación: la puede usar el dueño del predio o el propio profesional (renuncia).
create function public.desactivar_profesional(p_asignacion_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_fila public.predio_profesionales;
begin
  select * into v_fila from public.predio_profesionales where id = p_asignacion_id for update;

  if not found or not (v_fila.usuario_id = v_uid or private.es_dueno_predio(v_fila.predio_id)) then
    raise exception 'Asignación no encontrada' using errcode = 'P0002';
  end if;
  if not v_fila.activo then
    return;
  end if;

  update public.predio_profesionales
  set activo = false, desactivado_at = now()
  where id = p_asignacion_id;
end;
$$;

-- Invitaciones pendientes del usuario actual, con el nombre del predio (aún no visible por RLS).
create function public.mis_invitaciones()
returns table (
  asignacion_id uuid,
  predio_id     uuid,
  predio_nombre text,
  dueno_nombre  text,
  rol_en_predio text,
  invitado_at   timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select pp.id, p.id, p.nombre, pf.nombre_visible, pp.rol_en_predio, pp.invitado_at
  from public.predio_profesionales pp
  join public.predios p on p.id = pp.predio_id
  left join public.perfiles pf on pf.usuario_id = p.user_id
  where pp.usuario_id = (select auth.uid())
    and pp.activo
    and pp.aceptado_at is null
  order by pp.invitado_at desc;
$$;

revoke all on function
  public.invitar_profesional(uuid, text, text), public.responder_invitacion(uuid, boolean),
  public.desactivar_profesional(uuid), public.mis_invitaciones()
from public, anon;

grant execute on function
  public.invitar_profesional(uuid, text, text), public.responder_invitacion(uuid, boolean),
  public.desactivar_profesional(uuid), public.mis_invitaciones()
to authenticated;

comment on table public.perfiles is
  'Rol global del usuario. Solo service_role otorga el rol agronomo (CLAUDE.md §5.8).';
comment on table public.predio_profesionales is
  'Profesionales asignados a un predio por invitación del dueño. Se desactivan, no se borran.';
