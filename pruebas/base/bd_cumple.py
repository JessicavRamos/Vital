# Pruebas de base de datos de los cumpleaños (v25) sobre la réplica local con datos inventados.
# Las fechas se calculan desde HOY (hora de Bogotá), así las pruebas sirven cualquier día.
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
    rc, out, err = psql("begin;\n" + como("su") + PREP + prep + como(quien) + sql + "\nrollback;\n")
    tipo, valor = espera
    obtenido = out.splitlines()[-1] if out else ""
    if tipo == "ok": ok = rc == 0 and obtenido == str(valor)
    else: ok = rc != 0 and valor.lower() in err.lower(); obtenido = err.splitlines()[0] if err else obtenido
    RES.append(ok); print(("✔" if ok else "✘"), id, "-", desc, "| obtenido:", obtenido[:140])

HOY = "((now() at time zone 'America/Bogota')::date)"
def nac(anios, dias):  # nació hace `anios` años y cumple dentro de `dias` días
    return f"(({HOY} + {dias}) - interval '{anios} years')::date"
PREP = f"""set session_replication_role = replica;
insert into clientes (id, nombre, telefono, negocio_id, activo) overriding system value values
 (99101, 'Ana Cumple', '3009990101', 1, true), (99102, 'Inactivo', '3009990102', 1, false), (99103, 'Otra empresa', '3009990103', 2, true);
insert into mascotas (id, cliente_id, nombre, especie, negocio_id, fecha_nacimiento) overriding system value values
 (99101, 99101, 'Hoy3', 'perro', 1, {nac(3, 0)}),
 (99102, 99101, 'En6', 'gato', 1, {nac(1, 6)}),
 (99103, 99101, 'En7', 'perro', 1, {nac(2, 7)}),
 (99104, 99101, 'Ayer', 'perro', 1, {nac(2, -1)}),
 (99105, 99101, 'Recien', 'perro', 1, {HOY} - 2),
 (99106, 99102, 'DeInactivo', 'perro', 1, {nac(4, 1)}),
 (99107, 99103, 'DeVetNorte', 'perro', 2, {nac(5, 2)});
set session_replication_role = origin;
"""
LISTA = "select string_agg(mascota || ':' || anios || ':' || dias_faltan, ',' order by cumple, mascota) from cumpleanos_proximos(7) where mascota_id between 99101 and 99199;"
prueba("C1", "Lista de la semana: hoy (3 años) y en 6 días (1 año); no 7 días, ni ayer, ni bebés, ni clientes inactivos", ADMIN, LISTA, ("ok", "Hoy3:3:0,En6:1:6"))
prueba("C2", "Colaborador ve la misma lista", COL, LISTA, ("ok", "Hoy3:3:0,En6:1:6"))
prueba("C3", "Otra empresa no ve los cumpleaños de Pet Garden (y sí los suyos)", ADMIN_VN, LISTA, ("ok", "DeVetNorte:5:2"))
prueba("C4", "Felicitar: queda marcada con quién y cuándo", COL,
       "insert into cumpleanos_felicitados (mascota_id, cumple) select mascota_id, cumple from cumpleanos_proximos(7) where mascota_id = 99101;\n"
       "select (felicitado_id is not null and felicitado_por is not null)::text from cumpleanos_proximos(7) where mascota_id = 99101;", ("ok", "true"))
prueba("C5", "No se felicita dos veces el mismo cumpleaños", ADMIN,
       "insert into cumpleanos_felicitados (mascota_id, cumple) values (99101, " + HOY + ");\n"
       "insert into cumpleanos_felicitados (mascota_id, cumple) values (99101, " + HOY + ");", ("error", "duplicate"))
prueba("C6", "Deshacer la felicitación la devuelve a la lista", ADMIN,
       "insert into cumpleanos_felicitados (mascota_id, cumple) values (99101, " + HOY + ");\n"
       "delete from cumpleanos_felicitados where mascota_id = 99101;\n"
       "select (felicitado_id is null)::text from cumpleanos_proximos(7) where mascota_id = 99101;", ("ok", "true"))
prueba("C7", "Otra empresa no puede felicitar una mascota de Pet Garden", ADMIN_VN,
       "insert into cumpleanos_felicitados (mascota_id, cumple, negocio_id) values (99101, " + HOY + ", 1);", ("error", "row-level security"))
prueba("C8", "Nacido un 29 de febrero celebra el 28 en año no bisiesto", ADMIN,
       "update mascotas set fecha_nacimiento = '2024-02-29' where id = 99101;\n"
       "select cumple || ':' || anios from cumpleanos_proximos(366) where mascota_id = 99101;",
       ("ok", "2027-02-28:3"))
prueba("C9", "El administrador escribe su mensaje de cumpleaños", ADMIN,
       "update negocios set mensaje_cumpleanos = 'Feliz día {mascota}' where id = 1 returning mensaje_cumpleanos;", ("ok", "Feliz día {mascota}"))
prueba("C10", "Mensaje vacío: error (se guarda null para usar el de Vital)", ADMIN,
       "update negocios set mensaje_cumpleanos = '' where id = 1;", ("error", "check"))
prueba("C11", "Colaborador no cambia el mensaje", COL,
       "update negocios set mensaje_cumpleanos = 'x' where id = 1 returning 1;", ("ok", ""))
prueba("C12", "Empresa en pausa: no puede felicitar", COL,
       "insert into cumpleanos_felicitados (mascota_id, cumple) values (99101, " + HOY + ");",
       ("error", "en pausa"), prep="update negocios set estado = 'pausa' where id = 1;\n")
rc, out, err = psql("begin; set local role anon; select * from cumpleanos_proximos(7); rollback;")
ok = rc != 0 and "permission denied" in err; RES.append(ok); print(("✔" if ok else "✘"), "C13 - Sin sesión no se pueden consultar cumpleaños |", (err.splitlines() or [""])[0][:100])
print(f"\n{sum(RES)}/{len(RES)} pruebas bien")
sys.exit(0 if all(RES) else 1)
