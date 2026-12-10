-- Usuarios de prueba (inventados) para la nómina
set session_replication_role = replica;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'admin@pg.test', '{"nombre":"Ana Admin"}'),
 ('00000000-0000-0000-0000-0000000000c1', 'colab@pg.test', '{"nombre":"Carlos Colab"}'),
 ('00000000-0000-0000-0000-0000000000c2', 'colab2@pg.test', '{"nombre":"Diana Norte"}'),
 ('00000000-0000-0000-0000-0000000000a2', 'admin@vn.test', '{"nombre":"Victor VN"}'),
 ('00000000-0000-0000-0000-0000000000c3', 'colab@vn.test', '{"nombre":"Eva VN"}');
insert into perfiles (id, correo, nombre, rol, negocio_id) values
 ('00000000-0000-0000-0000-0000000000a1', 'admin@pg.test', 'Ana Admin', 'administrador', 1),
 ('00000000-0000-0000-0000-0000000000c1', 'colab@pg.test', 'Carlos Colab', 'empleado', 1),
 ('00000000-0000-0000-0000-0000000000c2', 'colab2@pg.test', 'Diana Norte', 'empleado', 1),
 ('00000000-0000-0000-0000-0000000000a2', 'admin@vn.test', 'Victor VN', 'administrador', 2),
 ('00000000-0000-0000-0000-0000000000c3', 'colab@vn.test', 'Eva VN', 'empleado', 2);
insert into usuarios_sedes (usuario_id, sede_id) values
 ('00000000-0000-0000-0000-0000000000c1', 1), ('00000000-0000-0000-0000-0000000000c2', 2),
 ('00000000-0000-0000-0000-0000000000c3', 3);
set session_replication_role = origin;
-- Vet Norte con turnos propios (empresa genérica, sin clases mañana/tarde/doble)
insert into turnos (negocio_id, sede_id, nombre, clase, hora_inicio, hora_fin, orden) values
 (2, 3, 'Apertura', 'otro', '07:00', '13:00', 1), (2, 3, 'Cierre', 'otro', '13:00', '19:00', 2);
insert into turnos_valores (negocio_id, turno_id, valor, desde, creado_por)
 select 2, id, 45000, '2026-11-01', 'prueba' from turnos where negocio_id = 2;
