-- Bloque 3 · Seguimiento temporal de tratamientos (SPEC R10, Fase 11; CLAUDE.md §5.11)
--
-- Una observación puede ser la detección inicial (por defecto) o un control posterior de un
-- tratamiento con prescripción aprobada (`prescrito` o `aplicado`, sobre un producto SAG
-- vigente), con la evolución observada. Las observaciones de seguimiento siguen el mismo
-- flujo que las demás: UUID de cliente, fotos, cola idempotente, clasificación y dictamen.
-- RLS no cambia: el dueño escribe sus observaciones y los profesionales asignados leen.

-- ---------------------------------------------------------------------------
-- Columnas
-- ---------------------------------------------------------------------------
alter table public.observaciones
  add column tratamiento_id uuid,
  add column tipo_registro text not null default 'deteccion_inicial'
    constraint observaciones_tipo_registro_check
      check (tipo_registro in ('deteccion_inicial', 'seguimiento_tratamiento')),
  add column evolucion_observada text
    constraint observaciones_evolucion_observada_check
      check (evolucion_observada is null
        or evolucion_observada in ('en_mejoria', 'sin_cambios', 'empeorando', 'controlado'));

-- Un control exige el tratamiento y la evolución; una detección inicial no lleva ninguno.
alter table public.observaciones
  add constraint observaciones_seguimiento_coherente check (
    (tipo_registro = 'seguimiento_tratamiento'
      and tratamiento_id is not null and evolucion_observada is not null)
    or (tipo_registro = 'deteccion_inicial'
      and tratamiento_id is null and evolucion_observada is null)
  );

-- El tratamiento debe ser del mismo predio (FK compuesta, como siembra y subparcela).
alter table public.tratamientos
  add constraint tratamientos_id_predio_key unique (id, predio_id);

-- NO ACTION (no RESTRICT): se verifica al final de la sentencia. Así la cascada al borrar un
-- predio (que borra observaciones y tratamientos a la vez) funciona, pero no se puede borrar
-- un tratamiento que tenga controles. Con `tratamiento_id` nulo la FK no se evalúa.
alter table public.observaciones
  add constraint observaciones_tratamiento_mismo_predio_fkey
    foreign key (tratamiento_id, predio_id)
    references public.tratamientos (id, predio_id)
    on delete no action;

create index observaciones_tratamiento_id_idx
  on public.observaciones (tratamiento_id)
  where tratamiento_id is not null;

-- ---------------------------------------------------------------------------
-- Trigger: solo se vincula a tratamientos con prescripción aprobada
-- ---------------------------------------------------------------------------
-- Se valida al crear el vínculo o al cambiarlo. Un tratamiento `historico` (sin prescripción)
-- o `anulado` no admite controles nuevos; los controles ya registrados se conservan si después
-- se anula la prescripción (trazabilidad).
create function private.validar_seguimiento_tratamiento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado text;
begin
  if new.tratamiento_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.tratamiento_id is not distinct from old.tratamiento_id then
    return new;
  end if;

  select t.estado into v_estado
  from public.tratamientos t
  where t.id = new.tratamiento_id and t.predio_id = new.predio_id;

  if v_estado is null then
    raise exception 'El tratamiento no existe en este predio' using errcode = 'P0002';
  end if;
  if v_estado not in ('prescrito', 'aplicado') then
    raise exception 'Solo se registran controles de tratamientos prescritos o aplicados'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function private.validar_seguimiento_tratamiento() from public, anon, authenticated;

create trigger observaciones_b_validar_seguimiento
  before insert or update of tratamiento_id, predio_id on public.observaciones
  for each row execute function private.validar_seguimiento_tratamiento();
