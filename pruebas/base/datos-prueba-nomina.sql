-- =====================================================================
-- DATOS DE PRUEBA DE NÓMINA · SOLO PARA vital-pruebas (NUNCA en la base real)
-- Carga días a TODAS las personas de la empresa, cada una con un caso distinto:
--   A · Christian:  Q2 noviembre y Q1 diciembre PAGADAS.
--   B · Valentina:  Q2 noviembre y Q1 diciembre PENDIENTES (en Q1, 1 día sin salida y un bono de $10.000).
--   C · Viviana:    Q2 noviembre PAGADA; Q1 diciembre PENDIENTE (con 1 turno incompleto).
--   D · Las demás (ej. Jessica Viviana): Q2 noviembre PAGADA con descuento; Q1 diciembre PENDIENTE y lista
--       para pagar, con un adelanto de −$20.000.
-- Días con horario cumplido, llegadas tarde, salidas antes, dobles, tardes, mañanas y otra sede.
-- Antes de cargar BORRA la nómina de todas las personas de la empresa del 16 de noviembre al 31 de diciembre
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
  v_id bigint; r record; per record;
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

  -- 1) Limpia lo de prueba anterior de toda la empresa en esas fechas
  delete from public.nomina_ajustes where negocio_id = v_neg and fecha between '2026-11-16' and '2026-12-31';
  delete from public.nomina_pagos   where negocio_id = v_neg and periodo_inicio in ('2026-11-16', '2026-12-01');
  delete from public.marcaciones    where negocio_id = v_neg and fecha between '2026-11-16' and '2026-12-09';

  -- 2) Valores de turno desde el 16/11 (si no había), iguales al primero que tenga cada turno
  insert into public.turnos_valores (negocio_id, turno_id, valor, desde, creado_por)
  select v_neg, t.id, (select v.valor from public.turnos_valores v where v.turno_id = t.id order by v.desde limit 1), '2026-11-16', 'Datos de prueba'
    from public.turnos t
   where t.negocio_id = v_neg
     and exists (select 1 from public.turnos_valores v where v.turno_id = t.id)
     and not exists (select 1 from public.turnos_valores v where v.turno_id = t.id and v.desde <= '2026-11-16');

  -- 3) Marcaciones por caso: (caso, día, entrada, salida o null = sin salida, ¿otra sede?)
  for per in
    select p.id, case when p.id = v_chr then 'A' when p.id = v_val then 'B' when p.id = v_viv then 'C' else 'D' end as caso
      from public.perfiles p where p.negocio_id = v_neg
  loop
  for r in
    select * from (values
      -- Christian · Q2 noviembre
      ('A', date '2026-11-16', time '08:00', time '14:15', false),   -- Mañana, cumplió
      ('A', '2026-11-17', '14:15', '21:00', false),                 -- Tarde, cumplió
      ('A', '2026-11-18', '08:25', '14:15', false),                 -- Mañana, 25 min tarde
      ('A', '2026-11-19', '09:00', '21:00', false),                 -- Doble, cumplió
      ('A', '2026-11-21', '14:40', '21:00', false),                 -- Tarde, 25 min tarde
      ('A', '2026-11-23', '08:00', '13:45', false),                 -- Mañana, salió 30 min antes
      ('A', '2026-11-25', '09:10', '20:50', false),                 -- Doble, 10 y 10 (dentro de la gracia)
      ('A', '2026-11-27', '08:05', '14:15', false),                 -- Mañana, 5 min (gracia)
      ('A', '2026-11-28', '14:15', '21:00', true),                -- Tarde en la otra sede
      -- Christian · Q1 diciembre
      ('A', '2026-12-01', '08:00', '14:15', false),
      ('A', '2026-12-02', '09:00', '21:00', false),
      ('A', '2026-12-03', '15:30', '21:00', false),                 -- Tarde, 1 hora y 15 tarde (alerta)
      ('A', '2026-12-04', '08:12', '14:15', false),                 -- 12 min tarde
      ('A', '2026-12-05', '14:15', '20:30', false),                 -- salió 30 min antes
      ('A', '2026-12-06', '09:45', '21:00', false),                 -- Doble, 45 min tarde
      ('A', '2026-12-08', '07:55', '14:20', false),                 -- llegó antes, cumplió
      ('A', '2026-12-09', '14:15', '21:00', false),
      -- Valentina · Q2 noviembre (pendiente, se puede pagar)
      ('B', '2026-11-16', '14:15', '21:00', false),
      ('B', '2026-11-18', '08:40', '14:15', false),                 -- 40 min tarde
      ('B', '2026-11-20', '09:00', '21:00', false),                 -- Doble
      ('B', '2026-11-22', '08:00', '12:30', false),                 -- salió 1 hora y 45 antes
      ('B', '2026-11-24', '14:15', '21:00', false),
      ('B', '2026-11-26', '08:00', '14:15', false),
      ('B', '2026-11-29', '16:30', '21:00', false),                 -- 2 horas y 15 tarde (alerta)
      -- Valentina · Q1 diciembre (pendiente, con un día sin salida: no deja pagar hasta completarlo)
      ('B', '2026-12-01', '14:15', '21:00', false),
      ('B', '2026-12-02', '08:20', '14:15', false),                 -- 20 min tarde
      ('B', '2026-12-03', '09:00', '21:00', false),
      ('B', '2026-12-04', '08:00', null,    false),                 -- SIN SALIDA
      ('B', '2026-12-06', '14:15', '21:00', false),
      ('B', '2026-12-07', '09:30', '14:15', false),                 -- 1 hora y media tarde (alerta)
      ('B', '2026-12-09', '09:00', '20:00', false),                 -- Doble, salió 1 hora antes
      -- Viviana · Q2 noviembre (se paga abajo)
      ('C', '2026-11-17', '08:00', '14:15', false),
      ('C', '2026-11-19', '14:15', '21:00', false),
      ('C', '2026-11-21', '09:00', '21:00', false),
      ('C', '2026-11-24', '08:15', '14:15', false),                 -- 15 min tarde
      ('C', '2026-11-26', '14:15', '20:00', false),                 -- salió 1 hora antes
      ('C', '2026-11-28', '08:00', '14:15', false),
      -- Viviana · Q1 diciembre (pendiente, con un turno incompleto para revisar)
      ('C', '2026-12-01', '09:00', '21:00', false),
      ('C', '2026-12-02', '08:00', '09:30', false),                 -- INCOMPLETO (menos de la mitad)
      ('C', '2026-12-03', '14:30', '21:00', false),                 -- 15 min tarde
      ('C', '2026-12-05', '08:00', '14:15', false),
      ('C', '2026-12-07', '14:15', '21:00', false),
      ('C', '2026-12-08', '09:20', '21:00', false),                 -- Doble, 20 min tarde
      ('C', '2026-12-09', '08:00', '14:15', false),
      -- Caso D · Q2 noviembre (se paga con descuento)
      ('D', '2026-11-16', '09:00', '21:00', false),                    -- Doble
      ('D', '2026-11-18', '14:30', '21:00', false),                    -- 15 min tarde
      ('D', '2026-11-20', '08:00', '14:15', false),
      ('D', '2026-11-23', '14:15', '19:45', false),                    -- salió 1 hora y 15 antes
      ('D', '2026-11-25', '08:50', '14:15', false),                    -- 50 min tarde
      ('D', '2026-11-27', '09:00', '21:00', false),
      ('D', '2026-11-30', '08:00', '14:15', false),
      -- Caso D · Q1 diciembre (pendiente, se puede pagar)
      ('D', '2026-12-01', '08:00', '14:15', false),
      ('D', '2026-12-03', '08:35', '14:15', false),                    -- 35 min tarde
      ('D', '2026-12-04', '09:00', '21:00', false),
      ('D', '2026-12-06', '14:15', '21:00', true),                     -- en la otra sede
      ('D', '2026-12-08', '14:15', '20:40', false),                    -- salió 20 min antes
      ('D', '2026-12-09', '10:00', '14:15', false)                     -- 2 horas tarde (alerta)
    ) as x(caso, fecha, entra, sale, otra_sede)
    where x.caso = per.caso
  loop
    insert into public.marcaciones (negocio_id, sede_id, usuario_id, fecha, llegada, salida)
    values (v_neg, case when r.otra_sede then v_sede2 else v_sede end, per.id, r.fecha,
            (r.fecha + r.entra) at time zone 'America/Bogota',
            case when r.sale is null then null else (r.fecha + r.sale) at time zone 'America/Bogota' end)
    returning id into v_id;
    if r.sale is not null then perform public.calcular_marcacion(v_id); end if;
  end loop;
  end loop;

  -- 4) Ajustes pendientes en Q1 diciembre: bono para Valentina y adelanto (−) para las del caso D
  insert into public.nomina_ajustes (negocio_id, usuario_id, fecha, valor, nota, creado_por)
  values (v_neg, v_val, '2026-12-05', 10000, 'Bono por cubrir un turno (dato de prueba)', 'Datos de prueba');
  insert into public.nomina_ajustes (negocio_id, usuario_id, fecha, valor, nota, creado_por)
  select v_neg, p.id, '2026-12-07', -20000, 'Adelanto de nómina (dato de prueba)', 'Datos de prueba'
    from public.perfiles p where p.negocio_id = v_neg and p.id not in (v_chr, v_val, v_viv);

  -- 5) Pagos: se hacen "como Viviana" con la misma función de la pantalla (quedan congelados igual)
  perform set_config('request.jwt.claim.sub', v_viv::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_viv, 'email', c_correo_admin)::text, true);
  perform public.pagar_quincena(v_chr, '2026-11-16', 'nequi', true);          -- con el descuento sugerido
  perform public.pagar_quincena(v_chr, '2026-12-01', 'efectivo', false);      -- sin descuento
  perform public.pagar_quincena(v_viv, '2026-11-16', 'transferencia', false);
  for per in select p.id from public.perfiles p where p.negocio_id = v_neg and p.id not in (v_chr, v_val, v_viv) loop
    perform public.pagar_quincena(per.id, '2026-11-16', 'daviplata', true);   -- caso D, con descuento
  end loop;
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
   and p.negocio_id = (select negocio_id from public.perfiles where lower(correo) = 'jessicavramosr@gmail.com')
 group by 1, 2 order by 1, 2;
commit;
