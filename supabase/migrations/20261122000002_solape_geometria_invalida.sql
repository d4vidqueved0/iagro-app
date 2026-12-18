-- Fase 7 (corrección): el trigger de solape corre antes que el CHECK `ST_IsValid`, así que un
-- polígono autointersectado se informaba como "se superpone" (23P01) en vez de "geometría
-- inválida" (23514). Con una geometría inválida el trigger no evalúa el solape (ST_Relate sobre
-- geometrías inválidas no es confiable) y deja que el CHECK rechace la fila con el error correcto.

create or replace function private.validar_solape_subparcela()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_otra uuid;
begin
  if new.geometria is null or not extensions.st_isvalid(new.geometria) then
    return new;  -- lo rechaza subparcelas_geometria_valida (23514)
  end if;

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
