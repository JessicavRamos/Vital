-- =====================================================================
-- DALU Vital · v21 · "A quién buscar hoy": al escribir por WhatsApp sale de la lista
-- Guarda por qué salió cada mascota de la lista (descartada a mano o ya se le escribió)
-- y quién lo hizo. Vuelve a la lista sola con su próximo servicio, como siempre.
-- Se puede ejecutar más de una vez. Primero en vital-pruebas; después en producción.
-- =====================================================================
begin;
alter table public.pendientes_descartados
  add column if not exists motivo text not null default 'descartado';
alter table public.pendientes_descartados
  drop constraint if exists pendientes_descartados_motivo_check;
alter table public.pendientes_descartados
  add constraint pendientes_descartados_motivo_check check (motivo in ('descartado', 'whatsapp'));
alter table public.pendientes_descartados
  add column if not exists creado_por text default public.usuario_actual();
commit;
