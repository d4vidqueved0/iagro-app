-- ---------------------------------------------------------------------------
-- La fila propuesta del upsert cumple los CHECK de la revisión (QA final en emuladores)
--
-- 20261213000002 dejó pasar la base (`estado_revision` que el cliente veía) en la rama INSERT
-- cuando la fila ya existe. Pero PostgreSQL valida los CHECK sobre la fila PROPUESTA antes de
-- detectar el conflicto: con la base 'requiere_antecedentes' y sin fecha ni comentario (el
-- cliente no los envía), `observaciones_revision_fechada` y `observaciones_revision_comentada`
-- rechazaban la subida («No se pudo enviar»).
--
-- Ahora la rama INSERT copia a la fila propuesta la revisión vigente (comentario, revisor y fecha)
-- y, si aun así faltara algo para cumplir los CHECK, pone valores de relleno. Nada de esto se
-- guarda: la rama UPDATE restaura siempre las columnas de revisión desde OLD.
-- ---------------------------------------------------------------------------
create or replace function private.proteger_revision_observacion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_cliente text;
  vigente record;
begin
  if coalesce(current_setting('roya.contexto', true), '') = 'dictamen' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    select o.comentario_agronomo, o.revisado_por, o.fecha_revision into vigente
    from public.observaciones o where o.id = new.id;
    if found then
      -- Upsert de una fila existente: la base viaja a la rama UPDATE (que restaura OLD). La fila
      -- propuesta debe cumplir los CHECK, que se validan antes del ON CONFLICT.
      new.comentario_agronomo := coalesce(vigente.comentario_agronomo, 'base de la edición');
      new.revisado_por := vigente.revisado_por;
      new.fecha_revision := coalesce(vigente.fecha_revision, now());
      return new;
    end if;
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

  -- El agricultor responde a la solicitud de antecedentes editando la observación (notas,
  -- subparcela o fotos: tras cambiar fotos la app vuelve a subir la observación).
  if old.estado_revision = 'requiere_antecedentes' and base_cliente = 'requiere_antecedentes' then
    new.estado_revision := 'pendiente_revision';
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_revision_observacion() from public, anon, authenticated;
