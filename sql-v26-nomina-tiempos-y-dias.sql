-- =====================================================================
-- DALU Vital · v26 · Nómina: tiempos fáciles de leer y lista de días por persona
-- Menos de una hora: minutos exactos ("55 minutos").
-- Desde una hora: al cuarto de hora más cercano ("1 hora", "1 hora y 15", "1 hora y media", "2 horas").
-- Ej.: "Llegó 86 minutos tarde." ahora dice "Llegó 1 hora y media tarde."
-- Además, la liquidación de cada persona trae la lista de sus días (fecha, turno, entrada, salida y valor de cada día).
-- Requiere v24. Se puede ejecutar más de una vez. Primero en vital-pruebas; después en producción.
-- =====================================================================
-- Revisa que la base ya tenga la versión anterior (si no, se detiene sin cambiar nada)
do $$ begin
  if not (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'marcaciones' and column_name = 'incompleta')) then raise exception 'Falta v24 (turnos incompletos): corre primero sql-v24-turnos-incompletos.sql y después este.'; end if;
end $$;

begin;

create or replace function public.duracion_texto(p_min integer)
returns text language sql immutable set search_path = public as $$
  select case
    when coalesce(p_min, 0) < 60 then coalesce(p_min, 0) || case when p_min = 1 then ' minuto' else ' minutos' end
    else (round(p_min / 15.0)::int / 4) || case when round(p_min / 15.0)::int / 4 = 1 then ' hora' else ' horas' end
         || (array['', ' y 15', ' y media', ' y 45'])[round(p_min / 15.0)::int % 4 + 1]
  end
$$;
revoke all on function public.duracion_texto(integer) from public, anon;
grant execute on function public.duracion_texto(integer) to authenticated, service_role;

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
         'Llegó ' || public.duracion_texto(m.minutos_tarde) || ' tarde.'
  from public.marcaciones m join public.perfiles p on p.id = m.usuario_id
  where m.negocio_id = v_neg and m.minutos_tarde > v_cfg.alerta_tarde_min and m.fecha >= public.hoy_bogota() - 31
  order by 3 desc;
end $$;

create or replace function public.liquidacion_calculada(p_neg bigint, p_usuario uuid, p_inicio date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q record; v_cfg public.nomina_config := public.config_nomina(p_neg);
        v_turnos jsonb; v_ajustes jsonb; v_desc jsonb; v_tt numeric; v_ta numeric; v_ds numeric; v_sin_salida int; v_incompletos int; v_dias jsonb;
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
  -- Día por día (v26): fecha, sede, turno, valor del día y estado (ok, sin salida, incompleto)
  select coalesce(jsonb_agg(jsonb_build_object('fecha', m.fecha, 'sede', s.nombre, 'turno', t.nombre,
           'valor', case when m.salida is not null and not m.incompleta and t.id is not null then public.valor_turno(t.id, m.fecha) end,
           'estado', case when m.salida is null then 'sin_salida' when m.incompleta then 'incompleto' else 'ok' end,
           'tarde', m.minutos_tarde, 'temprano', m.minutos_temprano,
           'clase', t.clase, 'llegada', m.llegada, 'salida', m.salida) order by m.fecha), '[]')
    into v_dias
  from public.marcaciones m join public.sedes s on s.id = m.sede_id left join public.turnos t on t.id = m.turno_id
  where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.fecha between q.inicio and q.fin;
  select count(*) into v_sin_salida from public.marcaciones m
   where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.salida is null and m.fecha between q.inicio and q.fin;
  select count(*) into v_incompletos from public.marcaciones m
   where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.incompleta and m.fecha between q.inicio and q.fin;
  return jsonb_build_object('dias', v_dias, 'incompletos', v_incompletos, 'periodo_inicio', q.inicio, 'periodo_fin', q.fin, 'dia_pago', q.dia_pago,
    'turnos', v_turnos, 'total_turnos', v_tt, 'ajustes', v_ajustes, 'total_ajustes', v_ta,
    'descuentos', v_desc, 'descuento_sugerido', v_ds, 'sin_salida', v_sin_salida,
    'total_sin_descuento', v_tt + v_ta);
end $$;

commit;
