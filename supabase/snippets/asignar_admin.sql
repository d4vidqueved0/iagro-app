-- Asigna el rol `admin` (CLAUDE.md §5.8). Solo service_role: ejecutar en el SQL Editor de
-- Supabase (rol postgres/service_role), nunca desde la app. El admin aprueba o rechaza las
-- solicitudes de agrónomo desde la app (Cuenta → Solicitudes de agrónomos).

-- Reemplazar el correo.
-- update public.perfiles pf
-- set rol = 'admin'
-- from auth.users u
-- where u.id = pf.usuario_id
--   and lower(u.email) = lower('admin@ejemplo.cl');
