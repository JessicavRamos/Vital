-- =====================================================================
-- DALU Vital · v27 · Nómina: salir antes se descuenta completo (proporcional)
-- Llegar tarde: igual que antes (minutos de gracia y valor por bloque, en Reglas de la empresa).
-- Salir antes: sin gracia; se descuenta la parte del turno que no trabajó:
--   valor del turno × minutos que salió antes ÷ minutos que dura el turno (redondeado a $100).
--   Ej.: Tarde 14:15–21:00 ($38.000), sale 19:30 → 90 de 405 min → $8.400.
-- Los turnos incompletos (sin revisar) no suman descuento: ya no se pagan hasta revisarlos.
-- Requiere v26. Se puede ejecutar más de una vez. Primero en vital-pruebas; después en producción.
-- =====================================================================
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
                 where s.nspname = 'public' and p.proname = 'duracion_texto') then
    raise exception 'Falta v26 (tiempos y días de nómina): corre primero sql-v26-nomina-tiempos-y-dias.sql y después este.';
  end if;
end $$;

begin;

create or replace function public.descuento_salida(p_min integer, p_turno bigint, p_fecha date)
returns numeric language sql stable security definer set search_path = public as $$
  select case when coalesce(p_min, 0) <= 0 or t.id is null then 0
              else least(public.valor_turno(t.id, p_fecha),
                         round(coalesce(public.valor_turno(t.id, p_fecha), 0) * p_min
                               / nullif(extract(epoch from (t.hora_fin - t.hora_inicio)) / 60, 0), -2))
         end
    from (select 1) uno left join public.turnos t on t.id = p_turno
$$;
revoke all on function public.descuento_salida(integer, bigint, date) from public, anon, authenticated;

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
  -- v27: llegar tarde = gracia + bloques; salir antes = parte proporcional del turno, sin gracia
  select coalesce(jsonb_agg(jsonb_build_object('fecha', d.fecha, 'tarde', d.minutos_tarde, 'temprano', d.minutos_temprano,
                                               'valor_tarde', d.v_tarde, 'valor_temprano', d.v_temprano,
                                               'valor', d.v_tarde + d.v_temprano) order by d.fecha) filter (where d.v_tarde + d.v_temprano > 0), '[]'),
         coalesce(sum(d.v_tarde + d.v_temprano), 0)
    into v_desc, v_ds
  from (select m.fecha, m.minutos_tarde, m.minutos_temprano,
               public.descuento_minutos(m.minutos_tarde, v_cfg) v_tarde,
               public.descuento_salida(m.minutos_temprano, m.turno_id, m.fecha) v_temprano
          from public.marcaciones m
         where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.salida is not null and not m.incompleta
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

revoke all on function public.liquidacion_calculada(bigint, uuid, date) from public, anon, authenticated;

commit;
