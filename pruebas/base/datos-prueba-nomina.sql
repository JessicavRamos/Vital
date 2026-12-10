-- =====================================================================
-- DATOS DE PRUEBA DE NÓMINA · SOLO PARA vital-pruebas (NUNCA en la base real)
-- Christian: Q2 noviembre y Q1 diciembre PAGADAS.
-- Valentina: Q2 noviembre y Q1 diciembre PENDIENTES (en Q1 deja 1 día sin salida para probar).
-- Viviana:   Q2 noviembre PAGADA y Q1 diciembre PENDIENTE (con 1 turno incompleto para probar).
-- Días con horario cumplido, llegadas tarde, salidas antes, dobles, tardes, mañanas y otra sede.
-- Antes de cargar BORRA la nómina de esas tres personas del 16 de noviembre al 31 de diciembre
-- (marcaciones, pagos y ajustes), para poder correrlo varias veces. No toca el día de hoy en adelante
-- de las marcaciones (solo hasta el 9 de diciembre).
-- Si una quincena no tenía valor de turno (los valores empezaban el 1/12), agrega el mismo valor desde el 16/11.
-- =====================================================================
begin;
do $$
declare
  -- ===== Quiénes (cámbialo si los nombres o el correo son otros) =====
  c_correo_admin text := 'jessicavramosr@gmail.com';   -- Viviana (administradora): hace los pagos
  c_christian    text := '%ristian%';                   -- busca "Christian" o "Cristian"
  c_valentina    text := '%valen%';
  -- ===================================================================
  v_neg bigint; v_sede bigint; v_sede2 bigint; v_viv uuid; v_chr uuid; v_val uuid; v_n int;
  v_id bigint; r record;
begin
  select id into v_viv from public.perfiles where lower(correo) = lower(c_correo_admin);
  if v_viv is null then raise exception 'No encontré el perfil con correo %', c_correo_admin; end if;
  select negocio_id into v_neg from public.perfiles where id = v_viv;

  select count(*), min(id::text)::uuid into v_n, v_chr from public.perfiles where negocio_id = v_neg and nombre ilike c_christian;
  if v_n <> 1 then raise exception 'Busqué a Christian con "%" y encontré % personas. Cambia c_christian arriba.', c_christian, v_n; end if;
  select count(*), min(id::text)::uuid into v_n, v_val from public.perfiles where negocio_id = v_neg and nombre ilike c_valentina;
  if v_n <> 1 then raise exception 'Busqué a Valentina con "%" y encontré % personas. Cambia c_valentina arriba.', c_valentina, v_n; end if;

  select min(id) into v_sede from public.sedes where negocio_id = v_neg and activo;
  select coalesce(min(id) filter (where id <> v_sede), v_sede) into v_sede2 from public.sedes where negocio_id = v_neg and activo;
  if not exists (select 1 from public.turnos where sede_id = v_sede and activo) then
    raise exception 'La sede % no tiene turnos. Corre primero sql-v20-nomina.sql.', v_sede;
  end if;

  -- 1) Limpia lo de prueba anterior de estas tres personas
  delete from public.nomina_ajustes where usuario_id in (v_viv, v_chr, v_val) and fecha between '2026-11-16' and '2026-12-31';
  delete from public.nomina_pagos   where usuario_id in (v_viv, v_chr, v_val) and periodo_inicio in ('2026-11-16', '2026-12-01');
  delete from public.marcaciones    where usuario_id in (v_viv, v_chr, v_val) and fecha between '2026-11-16' and '2026-12-09';

  -- 2) Valores de turno desde el 16/11 (si no había), iguales al primero que tenga cada turno
  insert into public.turnos_valores (negocio_id, turno_id, valor, desde, creado_por)
  select v_neg, t.id, (select v.valor from public.turnos_valores v where v.turno_id = t.id order by v.desde limit 1), '2026-11-16', 'Datos de prueba'
    from public.turnos t
   where t.negocio_id = v_neg
     and exists (select 1 from public.turnos_valores v where v.turno_id = t.id)
     and not exists (select 1 from public.turnos_valores v where v.turno_id = t.id and v.desde <= '2026-11-16');

  -- 3) Marcaciones: (persona, día, entrada, salida o null = sin salida, sede)
  for r in
    select * from (values
      -- Christian · Q2 noviembre
      (v_chr, date '2026-11-16', time '08:00', time '14:15', v_sede),   -- Mañana, cumplió
      (v_chr, '2026-11-17', '14:15', '21:00', v_sede),                 -- Tarde, cumplió
      (v_chr, '2026-11-18', '08:25', '14:15', v_sede),                 -- Mañana, 25 min tarde
      (v_chr, '2026-11-19', '09:00', '21:00', v_sede),                 -- Doble, cumplió
      (v_chr, '2026-11-21', '14:40', '21:00', v_sede),                 -- Tarde, 25 min tarde
      (v_chr, '2026-11-23', '08:00', '13:45', v_sede),                 -- Mañana, salió 30 min antes
      (v_chr, '2026-11-25', '09:10', '20:50', v_sede),                 -- Doble, 10 y 10 (dentro de la gracia)
      (v_chr, '2026-11-27', '08:05', '14:15', v_sede),                 -- Mañana, 5 min (gracia)
      (v_chr, '2026-11-28', '14:15', '21:00', v_sede2),                -- Tarde en la otra sede
      -- Christian · Q1 diciembre
      (v_chr, '2026-12-01', '08:00', '14:15', v_sede),
      (v_chr, '2026-12-02', '09:00', '21:00', v_sede),
      (v_chr, '2026-12-03', '15:30', '21:00', v_sede),                 -- Tarde, 1 hora y 15 tarde (alerta)
      (v_chr, '2026-12-04', '08:12', '14:15', v_sede),                 -- 12 min tarde
      (v_chr, '2026-12-05', '14:15', '20:30', v_sede),                 -- salió 30 min antes
      (v_chr, '2026-12-06', '09:45', '21:00', v_sede),                 -- Doble, 45 min tarde
      (v_chr, '2026-12-08', '07:55', '14:20', v_sede),                 -- llegó antes, cumplió
      (v_chr, '2026-12-09', '14:15', '21:00', v_sede),
      -- Valentina · Q2 noviembre (pendiente, se puede pagar)
      (v_val, '2026-11-16', '14:15', '21:00', v_sede),
      (v_val, '2026-11-18', '08:40', '14:15', v_sede),                 -- 40 min tarde
      (v_val, '2026-11-20', '09:00', '21:00', v_sede),                 -- Doble
      (v_val, '2026-11-22', '08:00', '12:30', v_sede),                 -- salió 1 hora y 45 antes
      (v_val, '2026-11-24', '14:15', '21:00', v_sede),
      (v_val, '2026-11-26', '08:00', '14:15', v_sede),
      (v_val, '2026-11-29', '16:30', '21:00', v_sede),                 -- 2 horas y 15 tarde (alerta)
      -- Valentina · Q1 diciembre (pendiente, con un día sin salida: no deja pagar hasta completarlo)
      (v_val, '2026-12-01', '14:15', '21:00', v_sede),
      (v_val, '2026-12-02', '08:20', '14:15', v_sede),                 -- 20 min tarde
      (v_val, '2026-12-03', '09:00', '21:00', v_sede),
      (v_val, '2026-12-04', '08:00', null,    v_sede),                 -- SIN SALIDA
      (v_val, '2026-12-06', '14:15', '21:00', v_sede),
      (v_val, '2026-12-07', '09:30', '14:15', v_sede),                 -- 1 hora y media tarde (alerta)
      (v_val, '2026-12-09', '09:00', '20:00', v_sede),                 -- Doble, salió 1 hora antes
      -- Viviana · Q2 noviembre (se paga abajo)
      (v_viv, '2026-11-17', '08:00', '14:15', v_sede),
      (v_viv, '2026-11-19', '14:15', '21:00', v_sede),
      (v_viv, '2026-11-21', '09:00', '21:00', v_sede),
      (v_viv, '2026-11-24', '08:15', '14:15', v_sede),                 -- 15 min tarde
      (v_viv, '2026-11-26', '14:15', '20:00', v_sede),                 -- salió 1 hora antes
      (v_viv, '2026-11-28', '08:00', '14:15', v_sede),
      -- Viviana · Q1 diciembre (pendiente, con un turno incompleto para revisar)
      (v_viv, '2026-12-01', '09:00', '21:00', v_sede),
      (v_viv, '2026-12-02', '08:00', '09:30', v_sede),                 -- INCOMPLETO (menos de la mitad)
      (v_viv, '2026-12-03', '14:30', '21:00', v_sede),                 -- 15 min tarde
      (v_viv, '2026-12-05', '08:00', '14:15', v_sede),
      (v_viv, '2026-12-07', '14:15', '21:00', v_sede),
      (v_viv, '2026-12-08', '09:20', '21:00', v_sede),                 -- Doble, 20 min tarde
      (v_viv, '2026-12-09', '08:00', '14:15', v_sede)
    ) as x(usuario, fecha, entra, sale, sede)
  loop
    insert into public.marcaciones (negocio_id, sede_id, usuario_id, fecha, llegada, salida)
    values (v_neg, r.sede, r.usuario, r.fecha,
            (r.fecha + r.entra) at time zone 'America/Bogota',
            case when r.sale is null then null else (r.fecha + r.sale) at time zone 'America/Bogota' end)
    returning id into v_id;
    if r.sale is not null then perform public.calcular_marcacion(v_id); end if;
  end loop;

  -- 4) Un ajuste pendiente para Valentina (bono) en Q1 diciembre
  insert into public.nomina_ajustes (negocio_id, usuario_id, fecha, valor, nota, creado_por)
  values (v_neg, v_val, '2026-12-05', 10000, 'Bono por cubrir un turno (dato de prueba)', 'Datos de prueba');

  -- 5) Pagos: se hacen "como Viviana" con la misma función de la pantalla (quedan congelados igual)
  perform set_config('request.jwt.claim.sub', v_viv::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_viv, 'email', c_correo_admin)::text, true);
  perform public.pagar_quincena(v_chr, '2026-11-16', 'nequi', true);          -- con el descuento sugerido
  perform public.pagar_quincena(v_chr, '2026-12-01', 'efectivo', false);      -- sin descuento
  perform public.pagar_quincena(v_viv, '2026-11-16', 'transferencia', false);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Resumen para revisar
select p.nombre as persona,
       case when m.fecha < '2026-12-01' then 'Q2 noviembre' else 'Q1 diciembre' end as quincena,
       count(*) as dias,
       count(*) filter (where m.salida is null) as sin_salida,
       count(*) filter (where m.incompleta) as incompletos,
       bool_or(np.id is not null) as pagada,
       max(np.total) as total_pagado
  from public.marcaciones m
  join public.perfiles p on p.id = m.usuario_id
  left join public.nomina_pagos np on np.usuario_id = m.usuario_id
        and np.periodo_inicio = case when m.fecha < '2026-12-01' then date '2026-11-16' else date '2026-12-01' end
 where m.fecha between '2026-11-16' and '2026-12-09'
   and p.id in (select id from public.perfiles where lower(correo) = 'jessicavramosr@gmail.com' or nombre ilike '%ristian%' or nombre ilike '%valen%')
 group by 1, 2 order by 1, 2;
commit;
