-- ---------------------------------------------------------------------------
-- Reinicio de la revisión solo si la edición respondía a la solicitud de antecedentes
--
-- Antes: cualquier cambio de `notas` sobre una observación en `requiere_antecedentes` la
-- devolvía a `pendiente_revision`. Una edición hecha sin conexión ANTES de que el agrónomo
-- pidiera antecedentes, sincronizada después, cerraba la solicitud sin que el agricultor la
-- hubiera visto (QA 2026-12).
--
-- Ahora el cliente móvil envía en la subida `estado_revision` con el valor que VEÍA al editar
-- (su «base»). El trigger lo lee antes de restaurar las columnas de revisión desde OLD:
--   * base = 'requiere_antecedentes' → el agricultor respondió: se reinicia, como antes.
--   * otra base → la edición es anterior a la solicitud: el estado se conserva.
--   * columna no enviada (APK anteriores) → NEW = OLD = 'requiere_antecedentes' → se reinicia,
--     el comportamiento previo.
-- Las columnas de revisión siguen escribiéndose solo con `dictaminar_observacion`: lo que envíe
-- el cliente nunca se guarda.
-- ---------------------------------------------------------------------------
create or replace function private.proteger_revision_observacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_cliente text;
begin
  if coalesce(current_setting('roya.contexto', true), '') = 'dictamen' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.estado_revision := 'pendiente_revision';
    new.comentario_agronomo := null;
    new.revisado_por := null;
    new.fecha_revision := null;
    return new;
  end if;

  -- Estado que el cliente veía al editar (solo se usa para decidir; no se guarda).
  base_cliente := new.estado_revision;

  new.estado_revision := old.estado_revision;
  new.comentario_agronomo := old.comentario_agronomo;
  new.revisado_por := old.revisado_por;
  new.fecha_revision := old.fecha_revision;

  -- El agricultor responde a la solicitud de antecedentes editando las notas.
  if old.estado_revision = 'requiere_antecedentes'
     and new.notas is distinct from old.notas
     and base_cliente = 'requiere_antecedentes' then
    new.estado_revision := 'pendiente_revision';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_revision_observacion() from public, anon, authenticated;
