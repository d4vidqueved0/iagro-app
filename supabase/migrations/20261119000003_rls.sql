-- Fase 0 · Row Level Security por propiedad del predio (CLAUDE.md §5.4)

-- ---------------------------------------------------------------------------
-- Privilegios: `anon` no accede a ninguna tabla; `authenticated` queda acotado por RLS.
-- ---------------------------------------------------------------------------
revoke all on table
  public.predios, public.siembras, public.observaciones,
  public.fotografias, public.predicciones_ia, public.tratamientos
from anon;

-- predicciones_ia solo la escribe el backend (service_role) tras validar propiedad.
revoke insert, update, delete on table public.predicciones_ia from authenticated;

alter table public.predios         enable row level security;
alter table public.siembras        enable row level security;
alter table public.observaciones   enable row level security;
alter table public.fotografias     enable row level security;
alter table public.predicciones_ia enable row level security;
alter table public.tratamientos    enable row level security;

-- ---------------------------------------------------------------------------
-- Funciones auxiliares (SECURITY DEFINER en esquema privado, no expuestas vía API)
-- ---------------------------------------------------------------------------
create function private.es_dueno_predio(p_predio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.predios p
    where p.id = p_predio_id and p.user_id = (select auth.uid())
  );
$$;

create function private.es_dueno_observacion(p_observacion_id uuid)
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
  );
$$;

create function private.es_dueno_fotografia(p_fotografia_id uuid)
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
  );
$$;

-- Variante para rutas de Storage: valida el formato UUID antes de convertir.
create function private.es_dueno_predio_texto(p_predio_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_predio_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.es_dueno_predio(p_predio_id::uuid)
    else false
  end;
$$;

revoke all on function
  private.es_dueno_predio(uuid), private.es_dueno_observacion(uuid),
  private.es_dueno_fotografia(uuid), private.es_dueno_predio_texto(text)
from public, anon;

grant execute on function
  private.es_dueno_predio(uuid), private.es_dueno_observacion(uuid),
  private.es_dueno_fotografia(uuid), private.es_dueno_predio_texto(text)
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- predios
-- ---------------------------------------------------------------------------
create policy predios_select on public.predios for select to authenticated
  using (user_id = (select auth.uid()));
create policy predios_insert on public.predios for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy predios_update on public.predios for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy predios_delete on public.predios for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- siembras
-- ---------------------------------------------------------------------------
create policy siembras_select on public.siembras for select to authenticated
  using ((select private.es_dueno_predio(predio_id)));
create policy siembras_insert on public.siembras for insert to authenticated
  with check ((select private.es_dueno_predio(predio_id)));
create policy siembras_update on public.siembras for update to authenticated
  using ((select private.es_dueno_predio(predio_id)))
  with check ((select private.es_dueno_predio(predio_id)));
create policy siembras_delete on public.siembras for delete to authenticated
  using ((select private.es_dueno_predio(predio_id)));

-- ---------------------------------------------------------------------------
-- observaciones
-- ---------------------------------------------------------------------------
create policy observaciones_select on public.observaciones for select to authenticated
  using (user_id = (select auth.uid()) and (select private.es_dueno_predio(predio_id)));
create policy observaciones_insert on public.observaciones for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.es_dueno_predio(predio_id)));
create policy observaciones_update on public.observaciones for update to authenticated
  using (user_id = (select auth.uid()) and (select private.es_dueno_predio(predio_id)))
  with check (user_id = (select auth.uid()) and (select private.es_dueno_predio(predio_id)));
create policy observaciones_delete on public.observaciones for delete to authenticated
  using (user_id = (select auth.uid()) and (select private.es_dueno_predio(predio_id)));

-- ---------------------------------------------------------------------------
-- fotografias (la ruta debe comenzar por el user_id del propietario)
-- ---------------------------------------------------------------------------
create policy fotografias_select on public.fotografias for select to authenticated
  using ((select private.es_dueno_observacion(observacion_id)));
create policy fotografias_insert on public.fotografias for insert to authenticated
  with check (
    (select private.es_dueno_observacion(observacion_id))
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );
create policy fotografias_update on public.fotografias for update to authenticated
  using ((select private.es_dueno_observacion(observacion_id)))
  with check (
    (select private.es_dueno_observacion(observacion_id))
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );
create policy fotografias_delete on public.fotografias for delete to authenticated
  using ((select private.es_dueno_observacion(observacion_id)));

-- ---------------------------------------------------------------------------
-- predicciones_ia (solo lectura para el propietario)
-- ---------------------------------------------------------------------------
create policy predicciones_ia_select on public.predicciones_ia for select to authenticated
  using ((select private.es_dueno_fotografia(fotografia_id)));

-- ---------------------------------------------------------------------------
-- tratamientos
-- ---------------------------------------------------------------------------
create policy tratamientos_select on public.tratamientos for select to authenticated
  using ((select private.es_dueno_predio(predio_id)));
create policy tratamientos_insert on public.tratamientos for insert to authenticated
  with check ((select private.es_dueno_predio(predio_id)));
create policy tratamientos_update on public.tratamientos for update to authenticated
  using ((select private.es_dueno_predio(predio_id)))
  with check ((select private.es_dueno_predio(predio_id)));
create policy tratamientos_delete on public.tratamientos for delete to authenticated
  using ((select private.es_dueno_predio(predio_id)));
