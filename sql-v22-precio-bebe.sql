-- =====================================================================
-- DALU Vital · v22 · PRECIO BEBÉ
-- - Cada raza (y cada sede) tiene un precio de "Baño bebé" (columna Bebé en Catálogos).
-- - Cada mascota puede tener su fecha de nacimiento. Es bebé hasta los meses que defina
--   la empresa (por defecto 6). Al agendar un Baño para un bebé se sugiere el precio bebé;
--   si la raza no lo tiene, se sugiere el normal.
-- - El precio "habitual" de una mascota (lo que pagó la última vez) ya no toma los baños
--   de cuando era bebé, para que al crecer se le sugiera el precio de adulto.
-- Se puede ejecutar más de una vez. Primero en vital-pruebas; después en producción.
-- =====================================================================
begin;

-- 1) Columnas nuevas
alter table public.razas        add column if not exists precio_bano_bebe numeric;
alter table public.precios_sede add column if not exists precio_bano_bebe numeric;
alter table public.mascotas     add column if not exists fecha_nacimiento date;
alter table public.negocios     add column if not exists meses_bebe integer not null default 6;

alter table public.razas        drop constraint if exists razas_precio_bano_bebe_check;
alter table public.razas        add  constraint razas_precio_bano_bebe_check check (precio_bano_bebe >= 0);
alter table public.precios_sede drop constraint if exists precios_sede_precio_bano_bebe_check;
alter table public.precios_sede add  constraint precios_sede_precio_bano_bebe_check check (precio_bano_bebe >= 0);
alter table public.mascotas     drop constraint if exists mascotas_fecha_nacimiento_check;
alter table public.mascotas     add  constraint mascotas_fecha_nacimiento_check check (fecha_nacimiento >= date '1990-01-01');
alter table public.negocios     drop constraint if exists negocios_meses_bebe_check;
alter table public.negocios     add  constraint negocios_meses_bebe_check check (meses_bebe between 1 and 24);

-- 2) La raza copia también el precio bebé a sus sedes (como los demás precios)
create or replace function public.razas_a_precios_sede()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.precios_sede (negocio_id, sede_id, raza_id, precio_bano, precio_corte, precio_corte_bano, precio_unas, recargo_medicado, precio_bano_bebe)
    select new.negocio_id, s.id, new.id, new.precio_bano, new.precio_corte, new.precio_corte_bano, new.precio_unas, new.recargo_medicado, new.precio_bano_bebe
    from public.sedes s where s.negocio_id = new.negocio_id
    on conflict do nothing;
  elsif (select count(*) from public.sedes s where s.negocio_id = new.negocio_id) = 1 then
    update public.precios_sede set precio_bano = new.precio_bano, precio_corte = new.precio_corte,
           precio_corte_bano = new.precio_corte_bano, precio_unas = new.precio_unas, recargo_medicado = new.recargo_medicado,
           precio_bano_bebe = new.precio_bano_bebe
    where raza_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists trg_razas_a_precios_sede on public.razas;
create trigger trg_razas_a_precios_sede after insert or update of precio_bano, precio_corte, precio_corte_bano, precio_unas, recargo_medicado, precio_bano_bebe
  on public.razas for each row execute function public.razas_a_precios_sede();

-- Una sede nueva copia los precios (también el bebé) de la primera sede
create or replace function public.copiar_precios_sede_nueva()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.precios_sede (negocio_id, sede_id, raza_id, precio_bano, precio_corte, precio_corte_bano, precio_unas, recargo_medicado, precio_bano_bebe)
  select new.negocio_id, new.id, p.raza_id, p.precio_bano, p.precio_corte, p.precio_corte_bano, p.precio_unas, p.recargo_medicado, p.precio_bano_bebe
  from public.precios_sede p
  where p.sede_id = (select min(id) from public.sedes where negocio_id = new.negocio_id and id <> new.id)
  on conflict do nothing;
  return new;
end $$;

-- 3) Vistas: se agregan las columnas nuevas AL FINAL (así no se rompe nada de lo que ya las usa)
create or replace view public.razas_sede with (security_invoker = true) as
 select sd.id as sede_id, r.id, r.nombre, r.especie,
        ps.precio_bano, ps.precio_corte, ps.precio_corte_bano, ps.precio_unas, ps.recargo_medicado,
        ps.precio_bano_bebe
   from public.razas r
   join public.sedes sd on sd.negocio_id = r.negocio_id
   left join public.precios_sede ps on ps.raza_id = r.id and ps.sede_id = sd.id;

-- mascotas_resumen: se reescribe con su definición actual + fecha_nacimiento al final
do $$
declare v_def text;
begin
  v_def := pg_get_viewdef('public.mascotas_resumen'::regclass, true);
  if position('fecha_nacimiento' in v_def) = 0 then
    v_def := regexp_replace(v_def, '\s+FROM\s+mascotas m', ', m.fecha_nacimiento' || chr(10) || '   FROM mascotas m');
    execute 'create or replace view public.mascotas_resumen with (security_invoker = true) as ' || v_def;
  end if;
end $$;

-- precio_habitual: sin los servicios y citas de cuando la mascota era bebé
create or replace view public.precio_habitual with (security_invoker = true) as
 select distinct on (x.mascota_id, x.tipo_id, x.sede_id) x.mascota_id, x.tipo_id, x.sede_id, x.precio
   from (select s.mascota_id, s.tipo_id, s.sede_id,
                s.precio_cobrado - coalesce(s.recargo_medicado, 0) as precio,
                s.fecha::timestamp as cuando
           from public.servicios s
          where s.precio_cobrado is not null
         union all
         select c.mascota_id, c.tipo_id, c.sede_id,
                c.precio_acordado - coalesce(c.recargo_medicado, 0),
                c.fecha_hora at time zone 'America/Bogota'
           from public.citas c
          where c.estado = 'pendiente' and c.precio_acordado is not null and c.tipo_id is not null) x
   join public.mascotas m on m.id = x.mascota_id
   join public.negocios n on n.id = m.negocio_id
  where m.fecha_nacimiento is null
     or x.cuando::date >= (m.fecha_nacimiento + make_interval(months => n.meses_bebe))::date
  order by x.mascota_id, x.tipo_id, x.sede_id, x.cuando desc;

commit;
