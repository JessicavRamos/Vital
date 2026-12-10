-- =====================================================================
-- DALU Vital · v24 · Turnos incompletos (decisión de QA)
-- Si alguien trabaja menos de la mitad de su turno, la marcación queda "incompleta":
--   · sale en "Para revisar" (Nómina y Hoy),
--   · no se suma a la liquidación y esa quincena no se puede pagar hasta revisarla,
--   · el administrador la revisa corrigiéndola (ajusta las horas o confirma con un motivo).
-- Necesita el v20. Se puede ejecutar más de una vez. Primero en vital-pruebas; después en producción.
-- =====================================================================
begin;

alter table public.marcaciones add column if not exists incompleta boolean not null default false;

create or replace function public.calcular_marcacion(p_id bigint, p_turno_fijo bigint default null)
returns void language plpgsql security definer set search_path = public as $$
declare m public.marcaciones; t public.turnos; v_turno bigint;
begin
  select * into m from public.marcaciones where id = p_id;
  if m.salida is null then
    update public.marcaciones set turno_id = coalesce(p_turno_fijo, turno_id), minutos_tarde = 0, minutos_temprano = 0, incompleta = false where id = p_id;
    return;
  end if;
  v_turno := coalesce(p_turno_fijo, public.reconocer_turno(m.sede_id, m.llegada, m.salida));
  select * into t from public.turnos where id = v_turno;
  update public.marcaciones set
    turno_id = v_turno,
    minutos_tarde = case when t.id is null then 0
      else greatest(0, floor(extract(epoch from (public.hora_bogota(m.llegada) - t.hora_inicio)) / 60))::int end,
    minutos_temprano = case when t.id is null then 0
      else greatest(0, floor(extract(epoch from (t.hora_fin - public.hora_bogota(m.salida))) / 60))::int end,
    -- Turno incompleto: trabajó menos de la mitad del turno. Si el administrador ya la corrigió, cuenta como revisada.
    incompleta = case when t.id is null or m.corregida then false
      else extract(epoch from (m.salida - m.llegada)) < extract(epoch from (t.hora_fin - t.hora_inicio)) / 2 end
  where id = p_id;
end $$;

create or replace function public.nomina_alertas()
returns table (tipo text, marcacion_id bigint, fecha date, persona text, detalle text)
language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); v_cfg public.nomina_config := public.config_nomina(v_neg);
begin
  return query
  select 'sin_salida', m.id, m.fecha, coalesce(nullif(trim(p.nombre), ''), p.correo),
         'Marcó llegada a las ' || public.hora_texto(m.llegada) || ' y no marcó salida.'
  from public.marcaciones m join public.perfiles p on p.id = m.usuario_id
  where m.negocio_id = v_neg and m.salida is null and m.fecha < public.hoy_bogota()
  union all
  select 'incompleto', m.id, m.fecha, coalesce(nullif(trim(p.nombre), ''), p.correo),
         'Trabajó ' || public.hora_texto(m.llegada) || ' a ' || public.hora_texto(m.salida)
         || ', menos de la mitad del turno ' || t.nombre || '. Revísalo (corrígelo o confírmalo) para poder pagarlo.'
  from public.marcaciones m join public.perfiles p on p.id = m.usuario_id join public.turnos t on t.id = m.turno_id
  where m.negocio_id = v_neg and m.incompleta
  union all
  select 'muy_tarde', m.id, m.fecha, coalesce(nullif(trim(p.nombre), ''), p.correo),
         'Llegó ' || m.minutos_tarde || ' minutos tarde.'
  from public.marcaciones m join public.perfiles p on p.id = m.usuario_id
  where m.negocio_id = v_neg and m.minutos_tarde > v_cfg.alerta_tarde_min and m.fecha >= public.hoy_bogota() - 31
  order by 3 desc;
end $$;

create or replace function public.liquidacion_calculada(p_neg bigint, p_usuario uuid, p_inicio date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q record; v_cfg public.nomina_config := public.config_nomina(p_neg);
        v_turnos jsonb; v_ajustes jsonb; v_desc jsonb; v_tt numeric; v_ta numeric; v_ds numeric; v_sin_salida int; v_incompletos int;
begin
  select * into q from public.quincena_de(p_inicio);
  -- Turnos por sede y tipo, cada uno con el valor vigente en su fecha
  select coalesce(jsonb_agg(jsonb_build_object('sede', x.sede, 'turno', x.turno, 'cantidad', x.cantidad,
                                               'valor', x.valor_unit, 'subtotal', x.subtotal) order by x.sede, x.orden, x.turno), '[]'),
         coalesce(sum(x.subtotal), 0)
    into v_turnos, v_tt
  from (select s.nombre sede, t.nombre turno, t.orden, public.valor_turno(t.id, m.fecha) valor_unit,
               count(*) cantidad, sum(public.valor_turno(t.id, m.fecha)) subtotal
          from public.marcaciones m join public.turnos t on t.id = m.turno_id join public.sedes s on s.id = m.sede_id
         where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.salida is not null and not m.incompleta
           and m.fecha between q.inicio and q.fin
         group by s.nombre, t.nombre, t.orden, public.valor_turno(t.id, m.fecha)) x;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'fecha', a.fecha, 'valor', a.valor, 'nota', a.nota,
                                               'automatico', a.automatico) order by a.fecha, a.id), '[]'),
         coalesce(sum(a.valor), 0)
    into v_ajustes, v_ta
  from public.nomina_ajustes a
  where a.usuario_id = p_usuario and a.negocio_id = p_neg and a.fecha between q.inicio and q.fin;
  -- Descuento sugerido: tardanzas y salidas tempranas (no se aplica solo)
  select coalesce(jsonb_agg(jsonb_build_object('fecha', d.fecha, 'tarde', d.minutos_tarde, 'temprano', d.minutos_temprano,
                                               'valor', d.valor) order by d.fecha) filter (where d.valor > 0), '[]'),
         coalesce(sum(d.valor), 0)
    into v_desc, v_ds
  from (select m.fecha, m.minutos_tarde, m.minutos_temprano,
               public.descuento_minutos(m.minutos_tarde, v_cfg) + public.descuento_minutos(m.minutos_temprano, v_cfg) valor
          from public.marcaciones m
         where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.salida is not null
           and m.fecha between q.inicio and q.fin) d;
  select count(*) into v_sin_salida from public.marcaciones m
   where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.salida is null and m.fecha between q.inicio and q.fin;
  select count(*) into v_incompletos from public.marcaciones m
   where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.incompleta and m.fecha between q.inicio and q.fin;
  return jsonb_build_object('incompletos', v_incompletos, 'periodo_inicio', q.inicio, 'periodo_fin', q.fin, 'dia_pago', q.dia_pago,
    'turnos', v_turnos, 'total_turnos', v_tt, 'ajustes', v_ajustes, 'total_ajustes', v_ta,
    'descuentos', v_desc, 'descuento_sugerido', v_ds, 'sin_salida', v_sin_salida,
    'total_sin_descuento', v_tt + v_ta);
end $$;

create or replace function public.pagar_quincena(p_usuario uuid, p_fecha date, p_medio text, p_aplicar_descuento boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); q record; v_liq jsonb; v_desc numeric; v_pago public.nomina_pagos;
begin
  select * into q from public.quincena_de(p_fecha);
  if q.inicio > public.hoy_bogota() then raise exception 'Esa quincena todavía no ha empezado.'; end if;
  if not exists (select 1 from public.perfiles where id = p_usuario and negocio_id = v_neg) then
    raise exception 'Esa persona no es de tu empresa.';
  end if;
  if exists (select 1 from public.nomina_pagos where usuario_id = p_usuario and periodo_inicio = q.inicio) then
    raise exception 'Esa quincena ya está pagada.';
  end if;
  v_liq := public.liquidacion_calculada(v_neg, p_usuario, q.inicio);
  if (v_liq ->> 'sin_salida')::int > 0 then
    raise exception 'Hay días sin salida en esta quincena. Complétalos antes de pagar.';
  end if;
  if coalesce((v_liq ->> 'incompletos')::int, 0) > 0 then
    raise exception 'Hay turnos incompletos sin revisar en esta quincena. Revísalos antes de pagar.';
  end if;
  v_desc := case when p_aplicar_descuento then (v_liq ->> 'descuento_sugerido')::numeric else 0 end;
  v_liq := v_liq || jsonb_build_object('descuento_aplicado', v_desc,
                                       'total', (v_liq ->> 'total_sin_descuento')::numeric - v_desc);
  insert into public.nomina_pagos (negocio_id, usuario_id, periodo_inicio, periodo_fin, total_turnos, total_ajustes,
                                   descuento_sugerido, descuento_aplicado, total, detalle, medio)
  values (v_neg, p_usuario, q.inicio, q.fin, (v_liq ->> 'total_turnos')::numeric, (v_liq ->> 'total_ajustes')::numeric,
          (v_liq ->> 'descuento_sugerido')::numeric, v_desc, (v_liq ->> 'total')::numeric, v_liq, p_medio)
  returning * into v_pago;
  update public.nomina_ajustes set pago_id = v_pago.id
   where usuario_id = p_usuario and negocio_id = v_neg and fecha between q.inicio and q.fin and pago_id is null;
  return jsonb_build_object('id', v_pago.id, 'total', v_pago.total);
end $$;

-- Recalcula las marcaciones que ya existen (las corregidas cuentan como revisadas)
do $$
declare r record;
begin
  for r in select id from public.marcaciones where salida is not null loop
    perform public.calcular_marcacion(r.id, (select turno_id from public.marcaciones where id = r.id and corregida));
  end loop;
end $$;

-- Mismos permisos que en v20
revoke all on function public.calcular_marcacion(bigint, bigint) from public, anon, authenticated;
revoke all on function public.liquidacion_calculada(bigint, uuid, date) from public, anon, authenticated;
revoke all on function public.nomina_alertas() from public, anon;
grant execute on function public.nomina_alertas() to authenticated;
revoke all on function public.pagar_quincena(uuid, date, text, boolean) from public, anon;
grant execute on function public.pagar_quincena(uuid, date, text, boolean) to authenticated;

commit;
