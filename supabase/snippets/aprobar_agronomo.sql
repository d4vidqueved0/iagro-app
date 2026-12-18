-- Revisión MANUAL de solicitudes del rol agrónomo (respaldo, CLAUDE.md §5.8). Lo habitual es que
-- un admin las resuelva en la app (RPC resolver_solicitud_agronomo; ver asignar_admin.sql).
-- Ejecutar en el SQL Editor de Supabase (rol postgres/service_role), nunca desde la app.

-- 1. Solicitudes pendientes, con los antecedentes para validar.
select pf.usuario_id, u.email, pf.nombre_visible, pf.telefono, pf.registro_profesional,
       pf.solicitud_agronomo_at
from public.perfiles pf
join auth.users u on u.id = pf.usuario_id
where pf.estado_solicitud_agronomo = 'pendiente'
order by pf.solicitud_agronomo_at;

-- 2a. Aprobar (reemplazar el UUID).
-- update public.perfiles
-- set rol = 'agronomo', estado_solicitud_agronomo = 'aprobada', motivo_rechazo_agronomo = null
-- where usuario_id = '00000000-0000-0000-0000-000000000000'
--   and estado_solicitud_agronomo = 'pendiente';

-- 2b. Rechazar (el usuario podrá volver a solicitarlo desde Cuenta).
-- update public.perfiles
-- set estado_solicitud_agronomo = 'rechazada', motivo_rechazo_agronomo = 'Motivo opcional'
-- where usuario_id = '00000000-0000-0000-0000-000000000000'
--   and estado_solicitud_agronomo = 'pendiente';
