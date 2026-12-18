-- Fase 7 · Subparcelas de trigo (SPEC §2.7, CLAUDE.md §5.7)
-- 1 predio → N subparcelas poligonales. UUIDv4 de cliente, RLS por dueño del predio,
-- índice espacial GIST y bloqueo de solapes entre subparcelas del mismo predio.

-- ---------------------------------------------------------------------------
-- Tabla
-- ---------------------------------------------------------------------------
create table public.subparcelas (
  id             uuid primary key default gen_random_uuid(),
  predio_id      uuid not null references public.predios (id) on delete cascade,
  nombre         text not null check (length(btrim(nombre)) between 1 and 120),
  variedad_trigo text check (variedad_trigo is null or length(variedad_trigo) <= 120),
  -- Calculada en el cliente con @turf/area; se conserva tal cual para trazabilidad.
  area_hectareas numeric(12, 4) not null check (area_hectareas > 0),
  geometria      extensions.geometry(Polygon, 4326) not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint subparcelas_id_predio_key unique (id, predio_id),
  constraint subparcelas_geometria_valida check (
    extensions.st_isvalid(geometria)
    and extensions.st_srid(geometria) = 4326
    -- 500 vértices + el punto de cierre del anillo.
    and extensions.st_npoints(geometria) <= 501
  )
);

create index subparcelas_predio_id_idx on public.subparcelas (predio_id);
create index subparcelas_geometria_gix on public.subparcelas using gist (geometria);

create trigger subparcelas_set_updated_at
  before update on public.subparcelas
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Solapes: el interior de una subparcela no puede cruzarse con el de otra del mismo
-- predio. Compartir un borde o un vértice está permitido (patrón DE-9IM '2********').
-- ---------------------------------------------------------------------------
create function private.validar_solape_subparcela()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_otra uuid;
begin
  select s.id into v_otra
  from public.subparcelas s
  where s.predio_id = new.predio_id
    and s.id <> new.id
    and s.geometria operator(extensions.&&) new.geometria
    and extensions.st_relate(s.geometria, new.geometria, '2********')
  limit 1;

  if v_otra is not null then
    raise exception 'La subparcela se superpone con otra del mismo predio (%)', v_otra
      using errcode = '23P01', hint = 'Ajusta los vértices para que solo compartan bordes.';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_solape_subparcela() from public, anon, authenticated;

create trigger subparcelas_validar_solape
  before insert or update of geometria, predio_id on public.subparcelas
  for each row execute function private.validar_solape_subparcela();

-- ---------------------------------------------------------------------------
-- Privilegios y RLS (mismo patrón que siembras)
-- ---------------------------------------------------------------------------
revoke all on table public.subparcelas from anon;
alter table public.subparcelas enable row level security;

create policy subparcelas_select on public.subparcelas for select to authenticated
  using ((select private.es_dueno_predio(predio_id)));
create policy subparcelas_insert on public.subparcelas for insert to authenticated
  with check ((select private.es_dueno_predio(predio_id)));
create policy subparcelas_update on public.subparcelas for update to authenticated
  using ((select private.es_dueno_predio(predio_id)))
  with check ((select private.es_dueno_predio(predio_id)));
create policy subparcelas_delete on public.subparcelas for delete to authenticated
  using ((select private.es_dueno_predio(predio_id)));

-- ---------------------------------------------------------------------------
-- Vínculo explícito observación → subparcela (estado fitosanitario por subparcela).
-- La subparcela, si existe, debe ser del mismo predio; al borrarla la observación se
-- conserva sin vínculo.
-- ---------------------------------------------------------------------------
alter table public.observaciones add column subparcela_id uuid;

alter table public.observaciones
  add constraint observaciones_subparcela_mismo_predio_fkey
  foreign key (subparcela_id, predio_id) references public.subparcelas (id, predio_id)
  on delete set null (subparcela_id);

create index observaciones_subparcela_id_idx on public.observaciones (subparcela_id);
