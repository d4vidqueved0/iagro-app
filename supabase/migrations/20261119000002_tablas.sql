-- Fase 0 · Modelo relacional y espacial (SPEC.md §2)
-- Los `id` los genera el cliente móvil (UUIDv4) para sincronización idempotente
-- (UPSERT ... ON CONFLICT (id)). `gen_random_uuid()` es solo un respaldo.

-- ---------------------------------------------------------------------------
-- predios
-- ---------------------------------------------------------------------------
create table public.predios (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre        text not null check (char_length(nombre) between 1 and 200),
  superficie_ha numeric(10, 2) check (superficie_ha > 0),
  ubicacion     extensions.geography(Point, 4326),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index predios_user_id_idx on public.predios (user_id);
create index predios_ubicacion_gix on public.predios using gist (ubicacion);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger predios_set_updated_at
  before update on public.predios
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- siembras
-- ---------------------------------------------------------------------------
create table public.siembras (
  id            uuid primary key default gen_random_uuid(),
  predio_id     uuid not null references public.predios (id) on delete cascade,
  cultivo       text not null default 'trigo',
  variedad      text,
  fecha_siembra date,
  created_at    timestamptz not null default now(),
  -- Permite FKs compuestas que garanticen que la siembra pertenece al mismo predio.
  constraint siembras_id_predio_key unique (id, predio_id)
);

create index siembras_predio_id_idx on public.siembras (predio_id);

-- ---------------------------------------------------------------------------
-- observaciones
-- ---------------------------------------------------------------------------
create table public.observaciones (
  id                uuid primary key default gen_random_uuid(),
  predio_id         uuid not null references public.predios (id) on delete cascade,
  siembra_id        uuid,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  coordenadas       extensions.geography(Point, 4326),
  precision_gps_m   numeric(8, 2) check (precision_gps_m >= 0),
  notas             text,
  -- {temperatura, humedad_relativa, precipitacion, fuente, timestamp_consulta}
  clima_snapshot    jsonb check (clima_snapshot is null or jsonb_typeof(clima_snapshot) = 'object'),
  fecha_observacion timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  constraint observaciones_id_predio_key unique (id, predio_id),
  -- La siembra (si existe) debe pertenecer al mismo predio de la observación.
  constraint observaciones_siembra_mismo_predio_fkey
    foreign key (siembra_id, predio_id) references public.siembras (id, predio_id)
    on delete set null (siembra_id)
);

create index observaciones_predio_id_idx on public.observaciones (predio_id);
create index observaciones_siembra_id_idx on public.observaciones (siembra_id);
create index observaciones_user_id_idx on public.observaciones (user_id);
create index observaciones_coordenadas_gix on public.observaciones using gist (coordenadas);

-- ---------------------------------------------------------------------------
-- fotografias
-- ---------------------------------------------------------------------------
create table public.fotografias (
  id             uuid primary key default gen_random_uuid(),
  observacion_id uuid not null references public.observaciones (id) on delete cascade,
  -- Ruta en el bucket privado `evidencias-campo`:
  -- {user_id}/{predio_id}/{observacion_id}/{fotografia_id}.jpg
  storage_path   text not null unique,
  sha256_hash    text not null check (sha256_hash ~ '^[0-9a-f]{64}$'),
  created_at     timestamptz not null default now()
);

create index fotografias_observacion_id_idx on public.fotografias (observacion_id);

-- ---------------------------------------------------------------------------
-- predicciones_ia (resultado ORIENTATIVO; no es diagnóstico agronómico)
-- ---------------------------------------------------------------------------
create table public.predicciones_ia (
  id                  uuid primary key default gen_random_uuid(),
  fotografia_id       uuid not null references public.fotografias (id) on delete cascade,
  -- CHECK con las 5 clases exactas se añade en la Fase 4, cuando se fije el mapeo del checkpoint.
  clase_predicha      text not null,
  confianza           numeric(5, 4) not null check (confianza between 0 and 1),
  distribucion_clases jsonb not null check (jsonb_typeof(distribucion_clases) = 'object'),
  modelo_arquitectura text not null default 'EfficientNetB0',
  checkpoint_version  text not null,
  created_at          timestamptz not null default now()
);

create index predicciones_ia_fotografia_id_idx on public.predicciones_ia (fotografia_id);

comment on table public.predicciones_ia is
  'Predicciones exclusivamente orientativas y preventivas. No constituyen diagnóstico agronómico; requieren validación profesional.';

-- ---------------------------------------------------------------------------
-- tratamientos
-- ---------------------------------------------------------------------------
create table public.tratamientos (
  id                 uuid primary key default gen_random_uuid(),
  predio_id          uuid not null references public.predios (id) on delete cascade,
  observacion_id     uuid,
  producto           text not null,
  ingrediente_activo text,
  dosis              text,
  fecha_aplicacion   date not null,
  notas              text,
  created_at         timestamptz not null default now(),
  constraint tratamientos_observacion_mismo_predio_fkey
    foreign key (observacion_id, predio_id) references public.observaciones (id, predio_id)
    on delete set null (observacion_id)
);

create index tratamientos_predio_id_idx on public.tratamientos (predio_id);
create index tratamientos_observacion_id_idx on public.tratamientos (observacion_id);
