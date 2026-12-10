-- =====================================================================
-- DALU Vital · v25 · CUMPLEAÑOS DE LAS MASCOTAS
-- - En Hoy aparece "Cumpleaños esta semana": mascotas (de clientes activos) que cumplen
--   entre hoy y los próximos 6 días, según su fecha de nacimiento. Solo desde el primer año.
-- - Al escribirles por WhatsApp quedan "felicitadas" y salen de la lista (se puede deshacer).
-- - Cada empresa puede escribir su propio mensaje de cumpleaños (Catálogos → Mensajes).
-- - Quien nació un 29 de febrero celebra el 28 en los años que no son bisiestos.
-- Requiere v22 (fecha de nacimiento). Se puede ejecutar más de una vez.
-- Primero en vital-pruebas; después en producción.
-- =====================================================================
-- Revisa que la base ya tenga la versión anterior (si no, se detiene sin cambiar nada)
do $$ begin
  if not (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mascotas' and column_name = 'fecha_nacimiento')) then raise exception 'Falta v22 (precio bebé y fecha de nacimiento): corre primero sql-v22-precio-bebe.sql y después este.'; end if;
end $$;

begin;

-- 1) Mensaje propio de cada empresa (vacío = el de Vital)
alter table public.negocios add column if not exists mensaje_cumpleanos text;
alter table public.negocios drop constraint if exists negocios_mensaje_cumpleanos_check;
alter table public.negocios add constraint negocios_mensaje_cumpleanos_check
  check (mensaje_cumpleanos is null or char_length(mensaje_cumpleanos) between 1 and 2000);

-- 2) Mascotas ya felicitadas (una vez por cumpleaños)
create table if not exists public.cumpleanos_felicitados (
  id          bigint generated always as identity primary key,
  negocio_id  bigint not null default public.mi_negocio() references public.negocios(id),
  mascota_id  bigint not null references public.mascotas(id) on delete cascade,
  cumple      date   not null,                       -- el día del cumpleaños que se felicitó
  creado_en   timestamptz not null default now(),
  creado_por  text default public.usuario_actual(),
  unique (mascota_id, cumple)
);
create index if not exists cumpleanos_felicitados_negocio_idx on public.cumpleanos_felicitados (negocio_id);
alter table public.cumpleanos_felicitados enable row level security;
drop policy if exists mi_negocio on public.cumpleanos_felicitados;
create policy mi_negocio on public.cumpleanos_felicitados to authenticated
  using (negocio_id = (select public.mi_negocio()))
  with check (negocio_id = (select public.mi_negocio()));
grant select, insert, delete on public.cumpleanos_felicitados to authenticated;
grant all on public.cumpleanos_felicitados to service_role;

drop trigger if exists trg_mismo_negocio_mascota_id on public.cumpleanos_felicitados;
create trigger trg_mismo_negocio_mascota_id before insert or update of negocio_id, mascota_id
  on public.cumpleanos_felicitados for each row execute function public.verificar_mismo_negocio('mascotas', 'mascota_id');
-- Empresa en pausa = solo lectura (como el resto de Vital)
drop trigger if exists trg_pausa on public.cumpleanos_felicitados;
create trigger trg_pausa before insert or update or delete on public.cumpleanos_felicitados
  for each statement execute function public.bloquear_si_pausa();

-- Para que buscar cumpleaños no recorra todas las mascotas cuando la empresa crezca
create index if not exists mascotas_con_nacimiento_idx on public.mascotas (negocio_id) where fecha_nacimiento is not null;

-- 3) Cumpleaños próximos (respeta los permisos de quien consulta: solo su empresa)
create or replace function public.cumpleanos_proximos(p_dias integer default 7)
returns table (
  mascota_id bigint, mascota text, especie text,
  cliente_id bigint, cliente text, telefono text,
  fecha_nacimiento date, cumple date, anios integer, dias_faltan integer,
  ultima_sede_id bigint,
  felicitado_id bigint, felicitado_en timestamptz, felicitado_por text
)
language sql stable security invoker set search_path = public as $$
  with hoy as (select (now() at time zone 'America/Bogota')::date as d),
  base as (
    select m.id, m.nombre, m.especie, m.fecha_nacimiento, c.id as cid, c.nombre as cnombre, c.telefono,
           -- cumpleaños de este año y del siguiente (29 de febrero → 28 si el año no es bisiesto)
           (make_date(extract(year from h.d)::int, 1, 1)
              + make_interval(years => 0, months => extract(month from m.fecha_nacimiento)::int - 1)
              + make_interval(days => extract(day from m.fecha_nacimiento)::int - 1))::date as este,
           (make_date(extract(year from h.d)::int + 1, 1, 1)
              + make_interval(months => extract(month from m.fecha_nacimiento)::int - 1)
              + make_interval(days => extract(day from m.fecha_nacimiento)::int - 1))::date as siguiente,
           h.d as hoy
      from public.mascotas m
      join public.clientes c on c.id = m.cliente_id
      cross join hoy h
     where m.fecha_nacimiento is not null and c.activo
  ),
  proximo as (
    select b.*,
           -- make_interval por días desborda (29-feb en año no bisiesto → 1-mar): se corrige al 28
           case when extract(month from b.fecha_nacimiento) = 2 and extract(day from b.fecha_nacimiento) = 29
                then (case when (make_date(extract(year from b.hoy)::int, 3, 1) - 1) >= b.hoy
                           then make_date(extract(year from b.hoy)::int, 3, 1) - 1
                           else make_date(extract(year from b.hoy)::int + 1, 3, 1) - 1 end)
                else (case when b.este >= b.hoy then b.este else b.siguiente end)
           end as fecha_cumple
      from base b
  )
  select p.id, p.nombre, p.especie, p.cid, p.cnombre, p.telefono,
         p.fecha_nacimiento, p.fecha_cumple,
         (extract(year from p.fecha_cumple) - extract(year from p.fecha_nacimiento))::int,
         (p.fecha_cumple - p.hoy)::int,
         (select s.sede_id from public.servicios s where s.mascota_id = p.id order by s.fecha desc, s.id desc limit 1),
         f.id, f.creado_en, f.creado_por
    from proximo p
    left join public.cumpleanos_felicitados f on f.mascota_id = p.id and f.cumple = p.fecha_cumple
   where p.fecha_cumple < p.hoy + greatest(1, least(coalesce(p_dias, 7), 366))
     and extract(year from p.fecha_cumple) - extract(year from p.fecha_nacimiento) >= 1
   order by p.fecha_cumple, p.nombre;
$$;
revoke all on function public.cumpleanos_proximos(integer) from public, anon;
grant execute on function public.cumpleanos_proximos(integer) to authenticated, service_role;

commit;
