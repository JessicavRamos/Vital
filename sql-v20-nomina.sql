-- =====================================================================
-- DALU Vital · v20 · NÓMINA Y TURNOS (NOM-01 a NOM-16)
-- Marcación de llegada y salida, turnos por sede con valores por fecha,
-- reconocimiento del turno, correcciones con registro, calendario,
-- liquidación quincenal, pagos congelados, ajustes y descuentos sugeridos.
--
-- Seguridad (NOM-13, NOM-14, SEG-05, SEG-18, SEG-32):
--   · El colaborador solo puede MARCAR (funciones marcar_llegada / marcar_salida) y ver
--     su propia marcación de hoy. No puede leer ninguna tabla de nómina.
--   · Todo lo demás es solo para el administrador de la misma empresa.
--   · La hora es la del servidor (now()), nunca la del equipo.
--   · Nadie marca por otro: las funciones usan siempre auth.uid().
--
-- Se ejecuta una sola vez (SQL Editor → Run). Va en una transacción.
-- Primero en vital-pruebas; después en producción.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 0) Módulo de plan: nómina (se puede apagar por plan desde DALU)
-- ---------------------------------------------------------------------
alter table public.planes add column if not exists nomina boolean not null default true;

-- ---------------------------------------------------------------------
-- 1) Configuración por empresa (NOM-04, NOM-15)
-- ---------------------------------------------------------------------
create table if not exists public.nomina_config (
  negocio_id        bigint primary key references public.negocios(id) on delete cascade default public.mi_negocio(),
  corte_llegada     time    not null default '11:30',  -- llegó antes de esto y salió después del corte de salida = Doble
  corte_salida      time    not null default '17:30',  -- salió antes de esto = Mañana
  gracia_min        integer not null default 10  check (gracia_min between 0 and 120),
  bloque_min        integer not null default 10  check (bloque_min between 1 and 120),
  valor_bloque      numeric not null default 500 check (valor_bloque >= 0),
  alerta_tarde_min  integer not null default 60  check (alerta_tarde_min between 1 and 600),
  actualizado_en    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2) Turnos por sede y su valor con fecha de inicio (NOM-03, NOM-10)
-- ---------------------------------------------------------------------
create table if not exists public.turnos (
  id           bigint generated always as identity primary key,
  negocio_id   bigint not null default public.mi_negocio() references public.negocios(id) on delete cascade,
  sede_id      bigint not null references public.sedes(id) on delete cascade,
  nombre       text   not null check (length(trim(nombre)) between 1 and 40),
  -- clase: cómo lo reconoce el sistema al marcar la salida (NOM-04). "otro" = por mayor coincidencia de horario.
  clase        text   not null default 'otro' check (clase in ('manana', 'tarde', 'doble', 'otro')),
  hora_inicio  time   not null,
  hora_fin     time   not null check (hora_fin > hora_inicio),
  activo       boolean not null default true,
  orden        integer not null default 0,
  creado_en    timestamptz not null default now(),
  unique (sede_id, nombre)
);
create index if not exists turnos_negocio_idx on public.turnos (negocio_id);

create table if not exists public.turnos_valores (
  id          bigint generated always as identity primary key,
  negocio_id  bigint not null default public.mi_negocio() references public.negocios(id) on delete cascade,
  turno_id    bigint not null references public.turnos(id) on delete cascade,
  valor       numeric not null check (valor >= 0 and valor < 100000000),
  desde       date   not null,
  creado_por  text   not null default public.usuario_actual(),
  creado_en   timestamptz not null default now(),
  unique (turno_id, desde)
);
create index if not exists turnos_valores_turno_idx on public.turnos_valores (turno_id, desde desc);

-- ---------------------------------------------------------------------
-- 3) Marcaciones (NOM-01, NOM-02, NOM-04, NOM-06, NOM-14)
-- ---------------------------------------------------------------------
create table if not exists public.marcaciones (
  id                bigint generated always as identity primary key,
  negocio_id        bigint not null references public.negocios(id) on delete cascade,
  sede_id           bigint not null references public.sedes(id),
  usuario_id        uuid   not null references public.perfiles(id) on delete cascade,
  fecha             date   not null,                      -- día (hora de Bogotá) de la llegada
  llegada           timestamptz not null,
  salida            timestamptz,
  turno_id          bigint references public.turnos(id),
  minutos_tarde     integer not null default 0,
  minutos_temprano  integer not null default 0,
  ubicacion_llegada jsonb,                                 -- {lat, lng, precision} si el equipo la dio
  ubicacion_salida  jsonb,
  corregida         boolean not null default false,
  creado_en         timestamptz not null default now(),
  unique (usuario_id, fecha),                              -- una sola llegada por persona y día
  check (salida is null or salida > llegada)
);
create index if not exists marcaciones_negocio_fecha_idx on public.marcaciones (negocio_id, fecha);
create index if not exists marcaciones_sin_salida_idx on public.marcaciones (negocio_id) where salida is null;

-- Registro de correcciones (NOM-05): quién, cuándo, por qué, y cómo estaba antes y después
create table if not exists public.marcaciones_cambios (
  id             bigint generated always as identity primary key,
  negocio_id     bigint not null references public.negocios(id) on delete cascade,
  marcacion_id   bigint not null references public.marcaciones(id) on delete cascade,
  cambiado_por   text   not null default public.usuario_actual(),
  cambiado_en    timestamptz not null default now(),
  motivo         text   not null check (length(trim(motivo)) between 3 and 300),
  antes          jsonb,
  despues        jsonb  not null
);
create index if not exists marcaciones_cambios_marcacion_idx on public.marcaciones_cambios (marcacion_id);

-- ---------------------------------------------------------------------
-- 4) Pagos (congelados) y ajustes (NOM-09, NOM-11, NOM-16)
-- ---------------------------------------------------------------------
create table if not exists public.nomina_pagos (
  id                  bigint generated always as identity primary key,
  negocio_id          bigint not null references public.negocios(id) on delete cascade,
  usuario_id          uuid   not null references public.perfiles(id),
  periodo_inicio      date   not null,
  periodo_fin         date   not null,
  total_turnos        numeric not null,
  total_ajustes       numeric not null,
  descuento_sugerido  numeric not null,
  descuento_aplicado  numeric not null,
  total               numeric not null,
  detalle             jsonb  not null,       -- copia congelada de la liquidación al momento de pagar
  medio               text   not null check (medio in ('efectivo', 'transferencia', 'nequi', 'daviplata', 'otro')),
  pagado_en           timestamptz not null default now(),
  pagado_por          text   not null default public.usuario_actual(),
  unique (usuario_id, periodo_inicio)
);
create index if not exists nomina_pagos_negocio_idx on public.nomina_pagos (negocio_id, periodo_inicio desc);

create table if not exists public.nomina_ajustes (
  id           bigint generated always as identity primary key,
  negocio_id   bigint not null references public.negocios(id) on delete cascade,
  usuario_id   uuid   not null references public.perfiles(id),
  fecha        date   not null,                 -- define la quincena en la que se paga
  valor        numeric not null check (valor <> 0 and abs(valor) < 100000000),
  nota         text   not null check (length(trim(nota)) between 3 and 300),
  automatico   boolean not null default false,  -- true = lo creó una corrección de una quincena ya pagada
  creado_por   text   not null default public.usuario_actual(),
  creado_en    timestamptz not null default now(),
  pago_id      bigint references public.nomina_pagos(id)
);
create index if not exists nomina_ajustes_usuario_idx on public.nomina_ajustes (usuario_id, fecha);

-- ---------------------------------------------------------------------
-- 5) Permisos: solo el administrador de la empresa lee; nadie escribe directo
--    en marcaciones, cambios, pagos ni ajustes (solo por las funciones de abajo).
-- ---------------------------------------------------------------------
alter table public.nomina_config       enable row level security;
alter table public.turnos              enable row level security;
alter table public.turnos_valores      enable row level security;
alter table public.marcaciones         enable row level security;
alter table public.marcaciones_cambios enable row level security;
alter table public.nomina_pagos        enable row level security;
alter table public.nomina_ajustes      enable row level security;

revoke all on public.nomina_config, public.turnos, public.turnos_valores, public.marcaciones,
  public.marcaciones_cambios, public.nomina_pagos, public.nomina_ajustes from anon, authenticated;

grant select, insert, update on public.nomina_config to authenticated;
grant select, insert, update on public.turnos to authenticated;
grant select, insert, delete on public.turnos_valores to authenticated;
grant select on public.marcaciones, public.marcaciones_cambios, public.nomina_pagos, public.nomina_ajustes to authenticated;

do $$
declare t text;
begin
  foreach t in array array['nomina_config', 'turnos', 'turnos_valores', 'marcaciones',
                           'marcaciones_cambios', 'nomina_pagos', 'nomina_ajustes'] loop
    execute format('drop policy if exists "%1$s_solo_admin" on public.%1$I', t);
    execute format('create policy "%1$s_solo_admin" on public.%1$I for all to authenticated
                    using (public.es_administrador() and negocio_id = (select public.mi_negocio()))
                    with check (public.es_administrador() and negocio_id = (select public.mi_negocio()))', t);
    -- Empresa en pausa = solo lectura (como el resto de Vital)
    execute format('drop trigger if exists trg_pausa on public.%I', t);
    execute format('create trigger trg_pausa before insert or update or delete on public.%I
                    for each statement execute function public.bloquear_si_pausa()', t);
  end loop;
end $$;

-- Un valor ya usado en una quincena pagada no se borra (NOM-10): se agrega uno nuevo con otra fecha.
create or replace function public.proteger_valor_turno()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.nomina_pagos p where p.negocio_id = old.negocio_id and p.periodo_fin >= old.desde) then
    raise exception 'Ese valor ya se usó en una quincena pagada. Para cambiarlo, agrega un valor nuevo desde una fecha.';
  end if;
  return old;
end $$;
drop trigger if exists trg_proteger_valor_turno on public.turnos_valores;
create trigger trg_proteger_valor_turno before delete on public.turnos_valores
  for each row execute function public.proteger_valor_turno();

-- Mismo negocio en las relaciones (como en el resto de las tablas)
drop trigger if exists trg_mismo_negocio_sede_id on public.turnos;
create trigger trg_mismo_negocio_sede_id before insert or update on public.turnos
  for each row execute function public.verificar_mismo_negocio('sedes', 'sede_id');
drop trigger if exists trg_mismo_negocio_turno_id on public.turnos_valores;
create trigger trg_mismo_negocio_turno_id before insert or update on public.turnos_valores
  for each row execute function public.verificar_mismo_negocio('turnos', 'turno_id');

-- ---------------------------------------------------------------------
-- 6) Ayudas internas
-- ---------------------------------------------------------------------
create or replace function public.hora_bogota(p timestamptz)
returns time language sql immutable as $$ select (p at time zone 'America/Bogota')::time $$;

-- "8:05 a. m." (como se escribe la hora en Vital)
create or replace function public.hora_texto(p timestamptz)
returns text language sql immutable as $$
  select to_char(p at time zone 'America/Bogota', 'FMHH12:MI')
         || case when extract(hour from p at time zone 'America/Bogota') < 12 then ' a. m.' else ' p. m.' end
$$;

create or replace function public.hoy_bogota()
returns date language sql stable as $$ select (now() at time zone 'America/Bogota')::date $$;

-- Quincena de una fecha (NOM-08): 1–15 se paga el 15; 16–fin de mes se paga el 1 del mes siguiente.
create or replace function public.quincena_de(p_fecha date, out inicio date, out fin date, out dia_pago date)
language sql immutable as $$
  select case when extract(day from p_fecha) <= 15 then date_trunc('month', p_fecha)::date
              else (date_trunc('month', p_fecha) + interval '15 days')::date end,
         case when extract(day from p_fecha) <= 15 then (date_trunc('month', p_fecha) + interval '14 days')::date
              else (date_trunc('month', p_fecha) + interval '1 month - 1 day')::date end,
         case when extract(day from p_fecha) <= 15 then (date_trunc('month', p_fecha) + interval '14 days')::date
              else (date_trunc('month', p_fecha) + interval '1 month')::date end
$$;

create or replace function public.config_nomina(p_negocio bigint)
returns public.nomina_config language sql stable security definer set search_path = public as $$
  select coalesce((select c from public.nomina_config c where c.negocio_id = p_negocio),
                  row(p_negocio, '11:30', '17:30', 10, 10, 500, 60, now())::public.nomina_config)
$$;

-- Valor de un turno en una fecha (el más reciente con "desde" <= fecha)
create or replace function public.valor_turno(p_turno bigint, p_fecha date)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select v.valor from public.turnos_valores v
                    where v.turno_id = p_turno and v.desde <= p_fecha order by v.desde desc limit 1), 0)
$$;

-- Reconoce el turno con las horas reales (NOM-04).
-- Con turnos de clase mañana/tarde/doble usa las horas de corte de la empresa:
--   llegó antes del corte de llegada y salió en o después del corte de salida → Doble;
--   salió antes del corte de salida → Mañana;  si no → Tarde.
-- Si la sede no tiene esas clases, elige el turno cuyo horario más se parece al real.
create or replace function public.reconocer_turno(p_sede bigint, p_llegada timestamptz, p_salida timestamptz)
returns bigint language plpgsql stable security definer set search_path = public as $$
declare
  v_cfg public.nomina_config; v_neg bigint; v_clase text; v_id bigint;
  l time := public.hora_bogota(p_llegada); s time := public.hora_bogota(p_salida);
begin
  select negocio_id into v_neg from public.sedes where id = p_sede;
  v_cfg := public.config_nomina(v_neg);
  if exists (select 1 from public.turnos where sede_id = p_sede and activo and clase in ('manana', 'tarde', 'doble')) then
    v_clase := case when l < v_cfg.corte_llegada and s >= v_cfg.corte_salida then 'doble'
                    when s < v_cfg.corte_salida then 'manana'
                    else 'tarde' end;
    select id into v_id from public.turnos where sede_id = p_sede and activo and clase = v_clase order by orden, id limit 1;
    if v_id is not null then return v_id; end if;
  end if;
  -- Por coincidencia: tiempo compartido / tiempo total entre los dos horarios
  select t.id into v_id from public.turnos t
   where t.sede_id = p_sede and t.activo
   order by greatest(0, extract(epoch from (least(s, t.hora_fin) - greatest(l, t.hora_inicio))))
            / nullif(extract(epoch from (greatest(s, t.hora_fin) - least(l, t.hora_inicio))), 0) desc nulls last,
            t.orden, t.id
   limit 1;
  return v_id;
end $$;

-- Recalcula turno y minutos de una marcación (al marcar salida o al corregir)
create or replace function public.calcular_marcacion(p_id bigint, p_turno_fijo bigint default null)
returns void language plpgsql security definer set search_path = public as $$
declare m public.marcaciones; t public.turnos; v_turno bigint;
begin
  select * into m from public.marcaciones where id = p_id;
  if m.salida is null then
    update public.marcaciones set turno_id = coalesce(p_turno_fijo, turno_id), minutos_tarde = 0, minutos_temprano = 0 where id = p_id;
    return;
  end if;
  v_turno := coalesce(p_turno_fijo, public.reconocer_turno(m.sede_id, m.llegada, m.salida));
  select * into t from public.turnos where id = v_turno;
  update public.marcaciones set
    turno_id = v_turno,
    minutos_tarde = case when t.id is null then 0
      else greatest(0, floor(extract(epoch from (public.hora_bogota(m.llegada) - t.hora_inicio)) / 60))::int end,
    minutos_temprano = case when t.id is null then 0
      else greatest(0, floor(extract(epoch from (t.hora_fin - public.hora_bogota(m.salida))) / 60))::int end
  where id = p_id;
end $$;

-- Descuento sugerido por minutos (NOM-15): gracia; desde ahí, valor por cada bloque completo
create or replace function public.descuento_minutos(p_min integer, p_cfg public.nomina_config)
returns numeric language sql immutable as $$
  select case when p_min <= p_cfg.gracia_min then 0
              else floor(p_min::numeric / p_cfg.bloque_min) * p_cfg.valor_bloque end
$$;

create or replace function public.exigir_admin()
returns bigint language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.mi_negocio();
begin
  if auth.uid() is null or v_neg is null or not public.es_administrador() then
    raise exception 'Esta acción es solo para el administrador.';
  end if;
  return v_neg;
end $$;

-- ---------------------------------------------------------------------
-- 7) Marcar llegada y salida (NOM-01, NOM-02, NOM-14) — cualquiera con sesión, solo para sí mismo
-- ---------------------------------------------------------------------
create or replace function public.limpiar_ubicacion(p jsonb)
returns jsonb language sql immutable as $$
  select case when p is null or jsonb_typeof(p) <> 'object'
                   or (p ->> 'lat') is null or (p ->> 'lng') is null then null
              when abs((p ->> 'lat')::numeric) > 90 or abs((p ->> 'lng')::numeric) > 180 then null
              else jsonb_build_object('lat', round((p ->> 'lat')::numeric, 6), 'lng', round((p ->> 'lng')::numeric, 6),
                                      'precision', round(coalesce((p ->> 'precision')::numeric, 0))) end
$$;

create or replace function public.marcar_llegada(p_sede_id bigint, p_ubicacion jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_neg bigint := public.mi_negocio(); v_hoy date := public.hoy_bogota(); v_llegada timestamptz;
begin
  if auth.uid() is null or v_neg is null then raise exception 'Inicia sesión para marcar.'; end if;
  if public.mi_empresa_en_pausa() then
    raise exception 'Tu empresa está en pausa: puedes consultar tu información, pero no hacer cambios. Comunícate con DALU para reactivarla.';
  end if;
  if not (p_sede_id = any(public.mis_sedes())) then raise exception 'No tienes acceso a esa sede.'; end if;
  if exists (select 1 from public.marcaciones where usuario_id = auth.uid() and fecha = v_hoy) then
    raise exception 'Ya marcaste tu llegada hoy.';
  end if;
  insert into public.marcaciones (negocio_id, sede_id, usuario_id, fecha, llegada, ubicacion_llegada)
  values (v_neg, p_sede_id, auth.uid(), v_hoy, now(), public.limpiar_ubicacion(p_ubicacion))
  returning llegada into v_llegada;
  return jsonb_build_object('llegada', v_llegada, 'salida', null);
end $$;

create or replace function public.marcar_salida(p_ubicacion jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.marcaciones;
begin
  if auth.uid() is null or public.mi_negocio() is null then raise exception 'Inicia sesión para marcar.'; end if;
  if public.mi_empresa_en_pausa() then
    raise exception 'Tu empresa está en pausa: puedes consultar tu información, pero no hacer cambios. Comunícate con DALU para reactivarla.';
  end if;
  select * into m from public.marcaciones where usuario_id = auth.uid() and fecha = public.hoy_bogota() for update;
  if not found then raise exception 'Primero marca tu llegada.'; end if;
  if m.salida is not null then raise exception 'Ya marcaste tu salida hoy.'; end if;
  update public.marcaciones set salida = greatest(now(), llegada + interval '1 second'),
                                ubicacion_salida = public.limpiar_ubicacion(p_ubicacion)
   where id = m.id;
  perform public.calcular_marcacion(m.id);
  return (select jsonb_build_object('llegada', llegada, 'salida', salida) from public.marcaciones where id = m.id);
end $$;

-- Lo único que el colaborador ve: sus horas de hoy (sin turno, sin valores)
create or replace function public.mi_marcacion_hoy()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('llegada', llegada, 'salida', salida)
                     from public.marcaciones where usuario_id = auth.uid() and fecha = public.hoy_bogota()),
                  jsonb_build_object('llegada', null, 'salida', null))
$$;

-- ---------------------------------------------------------------------
-- 8) Correcciones del administrador (NOM-05, NOM-06) y paso a la siguiente quincena (NOM-09)
-- ---------------------------------------------------------------------
create or replace function public.ajuste_si_ya_pagada(p_neg bigint, p_usuario uuid, p_fecha date,
                                                      p_valor_antes numeric, p_valor_despues numeric, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare q record; v_dest date;
begin
  select * into q from public.quincena_de(p_fecha);
  if p_valor_antes = p_valor_despues
     or not exists (select 1 from public.nomina_pagos where usuario_id = p_usuario and periodo_inicio = q.inicio) then
    return;
  end if;
  -- La quincena de hoy; si también está pagada, la siguiente.
  v_dest := public.hoy_bogota();
  while exists (select 1 from public.nomina_pagos where usuario_id = p_usuario
                 and periodo_inicio = (select inicio from public.quincena_de(v_dest))) loop
    v_dest := (select fin from public.quincena_de(v_dest)) + 1;
  end loop;
  insert into public.nomina_ajustes (negocio_id, usuario_id, fecha, valor, nota, automatico)
  values (p_neg, p_usuario, v_dest, p_valor_despues - p_valor_antes,
          'Corrección del ' || to_char(p_fecha, 'DD/MM/YYYY') || ' (quincena ya pagada): ' || p_motivo, true);
end $$;

create or replace function public.foto_marcacion(p_id bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('fecha', m.fecha, 'sede_id', m.sede_id, 'llegada', m.llegada, 'salida', m.salida,
                            'turno', t.nombre, 'turno_id', m.turno_id)
  from public.marcaciones m left join public.turnos t on t.id = m.turno_id where m.id = p_id
$$;

create or replace function public.corregir_marcacion(p_id bigint, p_llegada timestamptz, p_salida timestamptz,
                                                     p_turno_id bigint, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); m public.marcaciones; v_antes jsonb; v_val_antes numeric; v_val_desp numeric;
begin
  if coalesce(length(trim(p_motivo)), 0) < 3 then raise exception 'Escribe el motivo de la corrección.'; end if;
  select * into m from public.marcaciones where id = p_id and negocio_id = v_neg for update;
  if not found then raise exception 'No encontré esa marcación.'; end if;
  if p_llegada is null then raise exception 'La hora de llegada es obligatoria.'; end if;
  if p_salida is not null and p_salida <= p_llegada then raise exception 'La salida debe ser después de la llegada.'; end if;
  if (p_llegada at time zone 'America/Bogota')::date <> m.fecha then
    raise exception 'La llegada debe ser el mismo día de la marcación (%).', to_char(m.fecha, 'DD/MM/YYYY');
  end if;
  if p_turno_id is not null and not exists (select 1 from public.turnos where id = p_turno_id and sede_id = m.sede_id) then
    raise exception 'Ese turno no es de la sede de la marcación.';
  end if;
  v_antes := public.foto_marcacion(p_id);
  v_val_antes := case when m.turno_id is null or m.salida is null then 0 else public.valor_turno(m.turno_id, m.fecha) end;
  update public.marcaciones set llegada = p_llegada, salida = p_salida, corregida = true where id = p_id;
  perform public.calcular_marcacion(p_id, p_turno_id);
  select * into m from public.marcaciones where id = p_id;
  v_val_desp := case when m.turno_id is null or m.salida is null then 0 else public.valor_turno(m.turno_id, m.fecha) end;
  insert into public.marcaciones_cambios (negocio_id, marcacion_id, motivo, antes, despues)
  values (v_neg, p_id, trim(p_motivo), v_antes, public.foto_marcacion(p_id));
  perform public.ajuste_si_ya_pagada(v_neg, m.usuario_id, m.fecha, v_val_antes, v_val_desp, trim(p_motivo));
end $$;

-- El administrador agrega un día que la persona olvidó marcar por completo
create or replace function public.agregar_marcacion(p_usuario uuid, p_sede_id bigint, p_llegada timestamptz,
                                                    p_salida timestamptz, p_turno_id bigint, p_motivo text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); v_id bigint; v_fecha date; m public.marcaciones;
begin
  if coalesce(length(trim(p_motivo)), 0) < 3 then raise exception 'Escribe el motivo.'; end if;
  if p_llegada is null or p_salida is null or p_salida <= p_llegada then
    raise exception 'Escribe la llegada y una salida posterior.';
  end if;
  if not exists (select 1 from public.perfiles where id = p_usuario and negocio_id = v_neg) then
    raise exception 'Esa persona no es de tu empresa.';
  end if;
  if not exists (select 1 from public.sedes where id = p_sede_id and negocio_id = v_neg) then
    raise exception 'Esa sede no es de tu empresa.';
  end if;
  if p_turno_id is not null and not exists (select 1 from public.turnos where id = p_turno_id and sede_id = p_sede_id) then
    raise exception 'Ese turno no es de esa sede.';
  end if;
  v_fecha := (p_llegada at time zone 'America/Bogota')::date;
  if v_fecha > public.hoy_bogota() then raise exception 'No se puede agregar un día futuro.'; end if;
  if exists (select 1 from public.marcaciones where usuario_id = p_usuario and fecha = v_fecha) then
    raise exception 'Esa persona ya tiene marcación ese día: corrígela en vez de agregar otra.';
  end if;
  insert into public.marcaciones (negocio_id, sede_id, usuario_id, fecha, llegada, salida, corregida)
  values (v_neg, p_sede_id, p_usuario, v_fecha, p_llegada, p_salida, true) returning id into v_id;
  perform public.calcular_marcacion(v_id, p_turno_id);
  insert into public.marcaciones_cambios (negocio_id, marcacion_id, motivo, antes, despues)
  values (v_neg, v_id, trim(p_motivo), null, public.foto_marcacion(v_id));
  select * into m from public.marcaciones where id = v_id;
  perform public.ajuste_si_ya_pagada(v_neg, p_usuario, v_fecha, 0, public.valor_turno(m.turno_id, v_fecha), trim(p_motivo));
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 9) Calendario y alertas (NOM-06, NOM-07, NOM-15)
-- ---------------------------------------------------------------------
create or replace function public.marcaciones_periodo(p_desde date, p_hasta date, p_sede bigint default null, p_usuario uuid default null)
returns table (id bigint, fecha date, sede_id bigint, sede text, usuario_id uuid, persona text,
               llegada timestamptz, salida timestamptz, turno_id bigint, turno text, clase text,
               minutos_tarde integer, minutos_temprano integer, ubicacion_llegada jsonb, ubicacion_salida jsonb,
               corregida boolean, pagada boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin();
begin
  if p_hasta < p_desde or p_hasta - p_desde > 62 then raise exception 'Elige un periodo de hasta dos meses.'; end if;
  return query
  select m.id, m.fecha, m.sede_id, s.nombre, m.usuario_id, coalesce(nullif(trim(p.nombre), ''), p.correo),
         m.llegada, m.salida, m.turno_id, t.nombre, t.clase, m.minutos_tarde, m.minutos_temprano,
         m.ubicacion_llegada, m.ubicacion_salida, m.corregida,
         exists (select 1 from public.nomina_pagos np where np.usuario_id = m.usuario_id
                  and np.periodo_inicio = (select q.inicio from public.quincena_de(m.fecha) q))
  from public.marcaciones m
  join public.sedes s on s.id = m.sede_id
  join public.perfiles p on p.id = m.usuario_id
  left join public.turnos t on t.id = m.turno_id
  where m.negocio_id = v_neg and m.fecha between p_desde and p_hasta
    and (p_sede is null or m.sede_id = p_sede) and (p_usuario is null or m.usuario_id = p_usuario)
  order by m.fecha, m.llegada;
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
  select 'muy_tarde', m.id, m.fecha, coalesce(nullif(trim(p.nombre), ''), p.correo),
         'Llegó ' || m.minutos_tarde || ' minutos tarde.'
  from public.marcaciones m join public.perfiles p on p.id = m.usuario_id
  where m.negocio_id = v_neg and m.minutos_tarde > v_cfg.alerta_tarde_min and m.fecha >= public.hoy_bogota() - 31
  order by 3 desc;
end $$;

-- ---------------------------------------------------------------------
-- 10) Liquidación de una quincena (NOM-08, NOM-15, NOM-16)
-- ---------------------------------------------------------------------
create or replace function public.liquidacion_calculada(p_neg bigint, p_usuario uuid, p_inicio date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q record; v_cfg public.nomina_config := public.config_nomina(p_neg);
        v_turnos jsonb; v_ajustes jsonb; v_desc jsonb; v_tt numeric; v_ta numeric; v_ds numeric; v_sin_salida int;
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
         where m.usuario_id = p_usuario and m.negocio_id = p_neg and m.salida is not null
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
  return jsonb_build_object('periodo_inicio', q.inicio, 'periodo_fin', q.fin, 'dia_pago', q.dia_pago,
    'turnos', v_turnos, 'total_turnos', v_tt, 'ajustes', v_ajustes, 'total_ajustes', v_ta,
    'descuentos', v_desc, 'descuento_sugerido', v_ds, 'sin_salida', v_sin_salida,
    'total_sin_descuento', v_tt + v_ta);
end $$;

-- Una fila por persona con marcaciones, ajustes o pago en la quincena. Si ya se pagó, devuelve la copia congelada.
create or replace function public.liquidacion_quincena(p_fecha date)
returns table (usuario_id uuid, persona text, rol text, pagada boolean, liquidacion jsonb, pago jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); q record;
begin
  select * into q from public.quincena_de(p_fecha);
  return query
  with gente as (
    select m.usuario_id from public.marcaciones m where m.negocio_id = v_neg and m.fecha between q.inicio and q.fin
    union select a.usuario_id from public.nomina_ajustes a where a.negocio_id = v_neg and a.fecha between q.inicio and q.fin
    union select np.usuario_id from public.nomina_pagos np where np.negocio_id = v_neg and np.periodo_inicio = q.inicio
  )
  select p.id, coalesce(nullif(trim(p.nombre), ''), p.correo), p.rol, np.id is not null,
         coalesce(np.detalle, public.liquidacion_calculada(v_neg, p.id, q.inicio)),
         case when np.id is null then null else jsonb_build_object('id', np.id, 'total', np.total, 'medio', np.medio,
              'pagado_en', np.pagado_en, 'pagado_por', np.pagado_por, 'descuento_aplicado', np.descuento_aplicado) end
  from gente g join public.perfiles p on p.id = g.usuario_id
  left join public.nomina_pagos np on np.usuario_id = p.id and np.periodo_inicio = q.inicio
  order by 2;
end $$;

-- "Ya le pagamos" (NOM-09): guarda el pago con la liquidación congelada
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

-- Ajuste manual (NOM-16): solo en una quincena que aún no se ha pagado
create or replace function public.agregar_ajuste(p_usuario uuid, p_fecha date, p_valor numeric, p_nota text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); v_id bigint;
begin
  if coalesce(length(trim(p_nota)), 0) < 3 then raise exception 'La nota es obligatoria.'; end if;
  if p_valor is null or p_valor = 0 then raise exception 'Escribe un valor distinto de cero.'; end if;
  if not exists (select 1 from public.perfiles where id = p_usuario and negocio_id = v_neg) then
    raise exception 'Esa persona no es de tu empresa.';
  end if;
  if exists (select 1 from public.nomina_pagos where usuario_id = p_usuario
              and periodo_inicio = (select inicio from public.quincena_de(p_fecha))) then
    raise exception 'Esa quincena ya está pagada: agrega el ajuste en la siguiente.';
  end if;
  insert into public.nomina_ajustes (negocio_id, usuario_id, fecha, valor, nota)
  values (v_neg, p_usuario, p_fecha, p_valor, trim(p_nota)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.quitar_ajuste(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin();
begin
  delete from public.nomina_ajustes where id = p_id and negocio_id = v_neg and pago_id is null and not automatico;
  if not found then raise exception 'Ese ajuste no se puede quitar (ya se pagó o lo creó una corrección).'; end if;
end $$;

-- Aviso de pago en Hoy (NOM-12): desde el día anterior al pago y hasta que se pague
create or replace function public.nomina_por_pagar()
returns table (periodo_inicio date, periodo_fin date, dia_pago date, usuario_id uuid, persona text, total numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin(); v_hoy date := public.hoy_bogota(); q record; v_dia date;
begin
  -- Revisa la quincena actual y las dos anteriores
  v_dia := v_hoy;
  for i in 1..3 loop
    select * into q from public.quincena_de(v_dia);
    if q.dia_pago - 1 <= v_hoy then
      return query
      select q.inicio, q.fin, q.dia_pago, l.usuario_id, l.persona, (l.liquidacion ->> 'total_sin_descuento')::numeric
      from public.liquidacion_quincena(q.inicio) l
      where not l.pagada and (l.liquidacion ->> 'total_sin_descuento')::numeric <> 0;
    end if;
    v_dia := q.inicio - 1;
  end loop;
end $$;

-- Historial de pagos (NOM-11)
create or replace function public.historial_pagos(p_mes date default null, p_usuario uuid default null)
returns table (id bigint, usuario_id uuid, persona text, periodo_inicio date, periodo_fin date, total numeric,
               descuento_aplicado numeric, total_ajustes numeric, medio text, pagado_en timestamptz, pagado_por text, detalle jsonb)
language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin();
begin
  return query
  select np.id, np.usuario_id, coalesce(nullif(trim(p.nombre), ''), p.correo), np.periodo_inicio, np.periodo_fin, np.total,
         np.descuento_aplicado, np.total_ajustes, np.medio, np.pagado_en, np.pagado_por, np.detalle
  from public.nomina_pagos np join public.perfiles p on p.id = np.usuario_id
  where np.negocio_id = v_neg
    and (p_mes is null or date_trunc('month', np.periodo_inicio) = date_trunc('month', p_mes))
    and (p_usuario is null or np.usuario_id = p_usuario)
  order by np.periodo_inicio desc, 3;
end $$;

-- Personas de la empresa (para filtros y para agregar marcaciones)
create or replace function public.personas_nomina()
returns table (id uuid, persona text, rol text)
language plpgsql stable security definer set search_path = public as $$
declare v_neg bigint := public.exigir_admin();
begin
  return query select p.id, coalesce(nullif(trim(p.nombre), ''), p.correo), p.rol
  from public.perfiles p where p.negocio_id = v_neg order by 2;
end $$;

-- ---------------------------------------------------------------------
-- 11) Quién puede ejecutar qué: nada para anónimos; lo interno, para nadie desde la API
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.hora_bogota(timestamptz)', 'public.hora_texto(timestamptz)', 'public.hoy_bogota()', 'public.quincena_de(date)',
    'public.config_nomina(bigint)', 'public.valor_turno(bigint, date)', 'public.reconocer_turno(bigint, timestamptz, timestamptz)',
    'public.calcular_marcacion(bigint, bigint)', 'public.descuento_minutos(integer, public.nomina_config)', 'public.exigir_admin()',
    'public.limpiar_ubicacion(jsonb)', 'public.ajuste_si_ya_pagada(bigint, uuid, date, numeric, numeric, text)',
    'public.foto_marcacion(bigint)', 'public.liquidacion_calculada(bigint, uuid, date)', 'public.proteger_valor_turno()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'public.marcar_llegada(bigint, jsonb)', 'public.marcar_salida(jsonb)', 'public.mi_marcacion_hoy()',
    'public.corregir_marcacion(bigint, timestamptz, timestamptz, bigint, text)',
    'public.agregar_marcacion(uuid, bigint, timestamptz, timestamptz, bigint, text)',
    'public.marcaciones_periodo(date, date, bigint, uuid)', 'public.nomina_alertas()',
    'public.liquidacion_quincena(date)', 'public.pagar_quincena(uuid, date, text, boolean)',
    'public.agregar_ajuste(uuid, date, numeric, text)', 'public.quitar_ajuste(bigint)', 'public.nomina_por_pagar()',
    'public.historial_pagos(date, uuid)', 'public.personas_nomina()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 12) Turnos de Pet Garden (primer caso) en cada una de sus sedes, valores desde el 1 de diciembre de 2026
--     Solo si la empresa existe y aún no tiene turnos.
-- ---------------------------------------------------------------------
do $$
declare v_neg bigint; v_sede record; v_id bigint;
begin
  select id into v_neg from public.negocios where slug = 'petgarden';
  if v_neg is null or exists (select 1 from public.turnos where negocio_id = v_neg) then return; end if;
  insert into public.nomina_config (negocio_id) values (v_neg) on conflict do nothing;
  for v_sede in select id from public.sedes where negocio_id = v_neg loop
    insert into public.turnos (negocio_id, sede_id, nombre, clase, hora_inicio, hora_fin, orden)
    values (v_neg, v_sede.id, 'Mañana', 'manana', '08:00', '14:15', 1) returning id into v_id;
    insert into public.turnos_valores (negocio_id, turno_id, valor, desde, creado_por) values (v_neg, v_id, 38000, '2026-12-01', 'DALU');
    insert into public.turnos (negocio_id, sede_id, nombre, clase, hora_inicio, hora_fin, orden)
    values (v_neg, v_sede.id, 'Tarde', 'tarde', '14:15', '21:00', 2) returning id into v_id;
    insert into public.turnos_valores (negocio_id, turno_id, valor, desde, creado_por) values (v_neg, v_id, 38000, '2026-12-01', 'DALU');
    insert into public.turnos (negocio_id, sede_id, nombre, clase, hora_inicio, hora_fin, orden)
    values (v_neg, v_sede.id, 'Doble', 'doble', '09:00', '21:00', 3) returning id into v_id;
    insert into public.turnos_valores (negocio_id, turno_id, valor, desde, creado_por) values (v_neg, v_id, 70000, '2026-12-01', 'DALU');
  end loop;
end $$;

commit;
