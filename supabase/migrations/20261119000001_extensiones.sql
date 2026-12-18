-- Fase 0 · Extensiones requeridas
-- PostGIS en el esquema `extensions` (convención Supabase) para los tipos GEOGRAPHY.
create extension if not exists postgis with schema extensions;

-- Esquema privado (no expuesto por PostgREST) para funciones auxiliares de RLS.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;
