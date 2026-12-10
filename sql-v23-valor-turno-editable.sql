-- =====================================================================
-- DALU Vital · v23 · Arreglo: guardar un valor nuevo de turno (hallazgo de QA)
-- La pantalla "Turnos y valores" guarda con "insertar o actualizar" (si ya hay un valor
-- con esa misma fecha, lo reemplaza). Eso necesita permiso de actualizar, que faltaba.
-- Se protege igual que el borrado: un valor ya usado en una quincena pagada no se cambia.
-- Necesita el v20. Se puede ejecutar más de una vez. Primero en vital-pruebas; después en producción.
-- =====================================================================
begin;

create or replace function public.proteger_valor_turno()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.nomina_pagos p where p.negocio_id = old.negocio_id and p.periodo_fin >= old.desde) then
    raise exception 'Ese valor ya se usó en una quincena pagada. Para cambiarlo, agrega un valor nuevo desde una fecha posterior.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function public.proteger_valor_turno() from public, anon, authenticated;

drop trigger if exists trg_proteger_valor_turno on public.turnos_valores;
create trigger trg_proteger_valor_turno before update or delete on public.turnos_valores
  for each row execute function public.proteger_valor_turno();

grant update on public.turnos_valores to authenticated;  -- quién puede: solo el administrador (regla de la tabla)

commit;
