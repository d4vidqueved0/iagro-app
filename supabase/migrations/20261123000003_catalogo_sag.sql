-- Fase 8 · Catálogo normativo de plaguicidas autorizados por el SAG (Chile) (SPEC §2.10, R9)
--
-- Cada fila describe un producto para su uso en trigo: `periodo_carencia_dias` y
-- `tiempo_reingreso_horas` son los de la etiqueta oficial para ese cultivo. Los datos provienen
-- solo de fuentes oficiales del SAG verificadas (supabase/seed/seed_sag_trigo.json); nunca se
-- completan de memoria. Las filas no se borran: cambia `estado_vigencia`.

create table public.catalogo_plaguicidas_sag (
  id                         uuid primary key default gen_random_uuid(),
  numero_registro_sag        text not null unique
    check (char_length(btrim(numero_registro_sag)) between 1 and 40),
  nombre_comercial           text not null check (char_length(btrim(nombre_comercial)) between 1 and 200),
  ingrediente_activo         text not null check (char_length(btrim(ingrediente_activo)) between 1 and 300),
  cultivo_autorizado         text[] not null check (cardinality(cultivo_autorizado) between 1 and 100),
  plaga_objetivo             text[] not null check (cardinality(plaga_objetivo) between 1 and 100),
  dosis_etiqueta             text not null check (char_length(btrim(dosis_etiqueta)) between 1 and 500),
  periodo_carencia_dias      integer not null check (periodo_carencia_dias between 0 and 365),
  tiempo_reingreso_horas     integer not null check (tiempo_reingreso_horas between 0 and 720),
  estado_vigencia            text not null check (estado_vigencia in ('vigente', 'suspendido', 'cancelado')),
  fecha_actualizacion_fuente date not null,
  url_etiqueta_oficial       text not null check (url_etiqueta_oficial ~ '^https://[^[:space:]]+$'),
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now()
);

create index catalogo_sag_vigencia_idx on public.catalogo_plaguicidas_sag (estado_vigencia);
create index catalogo_sag_cultivo_gin on public.catalogo_plaguicidas_sag using gin (cultivo_autorizado);
create index catalogo_sag_updated_at_idx on public.catalogo_plaguicidas_sag (updated_at);

create trigger catalogo_sag_set_updated_at
  before update on public.catalogo_plaguicidas_sag
  for each row execute function public.set_updated_at();

-- Solo lectura para usuarios autenticados; lo escribe service_role (semilla).
revoke all on table public.catalogo_plaguicidas_sag from anon, authenticated;
grant select on table public.catalogo_plaguicidas_sag to authenticated;

alter table public.catalogo_plaguicidas_sag enable row level security;

create policy catalogo_sag_select on public.catalogo_plaguicidas_sag for select to authenticated
  using (true);

comment on table public.catalogo_plaguicidas_sag is
  'Plaguicidas autorizados por el SAG para trigo. Fuente: etiquetas oficiales verificadas; solo service_role escribe.';
