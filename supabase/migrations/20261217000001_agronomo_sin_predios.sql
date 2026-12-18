-- Solo el agricultor tiene predios propios (CLAUDE.md §5.8).
--
-- Un agrónomo (o admin) no crea predios y no ve como dueño los que tenía antes de cambiar de rol:
-- quedan en la base, ocultos, sin borrarse. La propiedad se decide en un solo lugar
-- (`private.es_dueno_*` y las políticas de `predios`), así que RLS de subparcelas, observaciones,
-- fotografías, tratamientos y Storage, las RPC del dueño (`invitar_profesional`,
-- `registrar_aplicacion`, …) y la descarga (`descargar_ids`/`descargar_cambios`, SECURITY
-- INVOKER) heredan la regla. El acceso profesional (`predios_select_profesional`,
-- `private.es_profesional_*`) no cambia.

-- ---------------------------------------------------------------------------
-- Rol global del usuario actual
-- ---------------------------------------------------------------------------
create function private.es_agricultor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles pf
    where pf.usuario_id = (select auth.uid()) and pf.rol = 'agricultor'
  );
$$;

revoke all on function private.es_agricultor() from public, anon;
grant execute on function private.es_agricultor() to authenticated, service_role;

comment on function private.es_agricultor() is
  'true si el usuario actual tiene rol global agricultor: solo él es dueño de predios.';

-- ---------------------------------------------------------------------------
-- Propiedad: dueño del predio y además agricultor
-- ---------------------------------------------------------------------------
create or replace function private.es_dueno_predio(p_predio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.predios p
    where p.id = p_predio_id and p.user_id = (select auth.uid())
  ) and private.es_agricultor();
$$;

create or replace function private.es_dueno_observacion(p_observacion_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.observaciones o
    join public.predios p on p.id = o.predio_id
    where o.id = p_observacion_id and p.user_id = (select auth.uid())
  ) and private.es_agricultor();
$$;

create or replace function private.es_dueno_fotografia(p_fotografia_id uuid)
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
    join public.predios p on p.id = o.predio_id
    where f.id = p_fotografia_id and p.user_id = (select auth.uid())
  ) and private.es_agricultor();
$$;

-- ---------------------------------------------------------------------------
-- Políticas de predios (propias): mismas condiciones + agricultor
-- ---------------------------------------------------------------------------
drop policy predios_select on public.predios;
drop policy predios_insert on public.predios;
drop policy predios_update on public.predios;
drop policy predios_delete on public.predios;

create policy predios_select on public.predios for select to authenticated
  using (user_id = (select auth.uid()) and (select private.es_agricultor()));
create policy predios_insert on public.predios for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.es_agricultor()));
create policy predios_update on public.predios for update to authenticated
  using (user_id = (select auth.uid()) and (select private.es_agricultor()))
  with check (user_id = (select auth.uid()) and (select private.es_agricultor()));
create policy predios_delete on public.predios for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.es_agricultor()));

-- ---------------------------------------------------------------------------
-- Contacto dueño ↔ profesional: el dueño cuenta solo si es agricultor
-- ---------------------------------------------------------------------------
create or replace function private.contacto_visible(p_usuario_id uuid)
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
      join public.perfiles dueno on dueno.usuario_id = p.user_id and dueno.rol = 'agricultor'
      where pp.activo and pp.aceptado_at is not null
        and (
          (p.user_id = (select auth.uid()) and pp.usuario_id = p_usuario_id)
          or (pp.usuario_id = (select auth.uid()) and p.user_id = p_usuario_id)
        )
    )
  );
$$;
