# Pruebas de base de datos del precio bebé (v22) sobre la réplica local con datos inventados.
import subprocess, sys
DB = sys.argv[1] if len(sys.argv) > 1 else "vital"
ADMIN, COL, ADMIN_VN = "00000000-0000-0000-0000-0000000000a1", "00000000-0000-0000-0000-0000000000c1", "00000000-0000-0000-0000-0000000000a2"
def psql(sql):
    r = subprocess.run(["sudo", "-u", "postgres", "psql", "-d", DB, "-At", "-v", "ON_ERROR_STOP=1", "-q"], input=sql, text=True, capture_output=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip()
def como(uid):
    if uid == "su": return "reset role;\n"
    return (f"reset role;\nselect set_config('request.jwt.claim.sub', '{uid}', true), set_config('request.jwt.claims', "
            f"(select json_build_object('sub', id, 'email', email, 'user_metadata', raw_user_meta_data)::text from auth.users where id = '{uid}'), true) \\g /dev/null\n"
            "set local role authenticated;\n")
RES = []
def prueba(id, desc, quien, sql, espera, prep=""):
    rc, out, err = psql("begin;\n" + (como("su") + prep if prep else "") + como(quien) + sql + "\nrollback;\n")
    tipo, valor = espera
    obtenido = out.splitlines()[-1] if out else ""
    if tipo == "ok": ok = rc == 0 and obtenido == str(valor)
    else: ok = rc != 0 and valor.lower() in err.lower(); obtenido = err.splitlines()[0] if err else obtenido
    RES.append(ok); print(("✔" if ok else "✘"), id, "-", desc, "| obtenido:", obtenido[:140])

# Mascota 1 de Pet Garden: nació el 1/1/2026 → bebé hasta el 1/7/2026 (6 meses)
SERV = """set session_replication_role = replica;
insert into clientes (id, nombre, telefono, negocio_id) overriding system value values (99001, 'Cliente bebé', '3009990001', 1);
insert into mascotas (id, cliente_id, nombre, especie, negocio_id, fecha_nacimiento) overriding system value values (99001, 99001, 'Toby bebé', 'perro', 1, '2026-01-01');
insert into servicios (mascota_id, tipo_id, fecha, precio_cobrado, negocio_id, sede_id) values
 (99001, (select id from tipos_servicio where negocio_id = 1 and nombre = 'Baño'), '2026-05-10', 20000, 1, 1),
 (99001, (select id from tipos_servicio where negocio_id = 1 and nombre = 'Baño'), '2026-08-10', 40000, 1, 1);
set session_replication_role = origin;
"""
HAB = "select coalesce((select precio::text from precio_habitual where mascota_id = 99001 and tipo_id = (select id from tipos_servicio where negocio_id = 1 and nombre = 'Baño') and sede_id = 1), 'sin');"
prueba("B1", "Precio habitual de adulto ignora el baño de cuando era bebé", ADMIN, HAB, ("ok", "40000"), prep=SERV)
prueba("B2", "Si solo tuvo baños de bebé, no hay precio habitual (se usa el de la raza)", ADMIN, HAB, ("ok", "sin"),
       prep=SERV.replace("'2026-08-10', 40000", "'2026-06-20', 22000"))
prueba("B3", "Sin fecha de nacimiento cuenta todo, como antes", ADMIN, HAB, ("ok", "40000"),
       prep=SERV.replace("'perro', 1, '2026-01-01'", "'perro', 1, null"))
prueba("B4", "Con 3 meses de bebé configurados, el baño de mayo ($20.000) ya cuenta como de adulto", ADMIN, HAB, ("ok", "20000"),
       prep=SERV.replace("'2026-08-10', 40000", "'2026-04-10', 40000").replace("set session_replication_role = origin;", "set session_replication_role = origin; update negocios set meses_bebe = 3 where id = 1;"))
prueba("B5", "Raza nueva copia el precio bebé a la sede (empresa con una sede)", ADMIN_VN,
       "insert into razas (nombre, especie, precio_bano, precio_bano_bebe) values ('Beagle prueba', 'perro', 40000, 25000);\n"
       "select precio_bano_bebe from razas_sede where nombre = 'Beagle prueba';", ("ok", "25000"))
prueba("B6", "Cambiar el precio bebé de la raza actualiza la sede", ADMIN_VN,
       "insert into razas (nombre, especie, precio_bano_bebe) values ('Pug prueba', 'perro', 25000);\n"
       "update razas set precio_bano_bebe = 27000 where nombre = 'Pug prueba';\n"
       "select precio_bano_bebe from precios_sede where raza_id = (select id from razas where nombre = 'Pug prueba');", ("ok", "27000"))
prueba("B7", "Precio bebé negativo: error", ADMIN, "update precios_sede set precio_bano_bebe = -1 where sede_id = 1;", ("error", "check"))
prueba("B8", "Sede nueva copia los precios bebé", ADMIN,
       "update precios_sede set precio_bano_bebe = 21000 where sede_id = 1;\n"
       "insert into sedes (negocio_id, nombre) values (1, 'Sede Sur');\n"
       "select count(*) from precios_sede where sede_id = (select id from sedes where nombre = 'Sede Sur') and precio_bano_bebe = 21000;",
       ("ok", "7"))
prueba("B9", "Colaborador no cambia el precio bebé", COL,
       "update precios_sede set precio_bano_bebe = 1 where sede_id = 1 returning 1;", ("ok", ""))
prueba("B10", "El administrador cambia hasta qué edad es bebé", ADMIN, "update negocios set meses_bebe = 4 where id = 1 returning meses_bebe;", ("ok", "4"))
prueba("B11", "Meses de bebé fuera de rango: error", ADMIN, "update negocios set meses_bebe = 30 where id = 1;", ("error", "check"))
prueba("B12", "Colaborador no cambia hasta qué edad es bebé", COL, "update negocios set meses_bebe = 9 where id = 1 returning meses_bebe;", ("ok", ""))
prueba("B13", "Fecha de nacimiento absurda: error", ADMIN, "update mascotas set fecha_nacimiento = '1900-01-01' where negocio_id = 1;", ("error", "check"))
prueba("B14", "mascotas_resumen trae la fecha de nacimiento", ADMIN,
       "update mascotas set fecha_nacimiento = '2026-10-01' where id = (select min(id) from mascotas where negocio_id = 1);\n"
       "select fecha_nacimiento from mascotas_resumen where mascota_id = (select min(id) from mascotas where negocio_id = 1);", ("ok", "2026-10-01"))
print(sum(RES), "/", len(RES), "pasaron")
