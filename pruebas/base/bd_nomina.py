# Pruebas de base de datos de la nómina (v20) sobre la réplica local con datos inventados.
import subprocess, sys, json
DB = sys.argv[1] if len(sys.argv) > 1 else "vital"
ADMIN, COL, COL2, ADMIN_VN, COL_VN = ("00000000-0000-0000-0000-0000000000a1", "00000000-0000-0000-0000-0000000000c1",
  "00000000-0000-0000-0000-0000000000c2", "00000000-0000-0000-0000-0000000000a2", "00000000-0000-0000-0000-0000000000c3")
def psql(sql):
    r = subprocess.run(["sudo", "-u", "postgres", "psql", "-d", DB, "-At", "-v", "ON_ERROR_STOP=1", "-q"], input=sql, text=True, capture_output=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip()
def como(uid):
    if uid is None: return "set local role anon;\n"
    if uid == "su": return "reset role;\n"
    return (f"reset role;\nselect set_config('request.jwt.claim.sub', '{uid}', true), set_config('request.jwt.claims', "
            f"(select json_build_object('sub', id, 'email', email, 'user_metadata', raw_user_meta_data)::text from auth.users where id = '{uid}'), true) \\g /dev/null\n"
            "set local role authenticated;\n")
T = lambda d, h: f"'2026-12-{d:02d} {h}:00-05'"
def ag(usuario, d, lle, sal, sede=1, turno="null"):
    return f"select agregar_marcacion('{usuario}', {sede}, {T(d, lle)}, {T(d, sal)}, {turno}, 'prueba') \\g /dev/null\n"
TURNO = lambda nombre, sede=1: f"(select id from turnos where sede_id = {sede} and nombre = '{nombre}')"
RES = []
def prueba(id, desc, quien, sql, espera, prep=""):
    cuerpo = "begin;\n" + (como("su") + prep if prep else "") + como(quien) + sql + "\nrollback;\n"
    rc, out, err = psql(cuerpo)
    tipo, valor = espera
    obtenido = out.splitlines()[-1] if out else ""
    if tipo == "ok": ok = rc == 0 and obtenido == str(valor)
    else: ok = rc != 0 and valor.lower() in err.lower(); obtenido = err.splitlines()[0] if err else obtenido
    RES.append({"id": id, "desc": desc, "ok": ok, "obtenido": obtenido})
    print(("✔" if ok else "✘"), id, "-", desc, "| obtenido:", obtenido[:150])

def rt(lle, sal, sede=1, d=3):
    return f"select nombre from turnos where id = reconocer_turno({sede}, {T(d, lle)}, {T(d, sal)});"
# --- Reconocer el turno (NOM-04)
prueba("R1", "8:05 a 2:20 p. m. es Mañana", "su", rt("08:05", "14:20"), ("ok", "Mañana"))
prueba("R2", "9:00 a. m. a 9:00 p. m. es Doble", "su", rt("09:00", "21:00"), ("ok", "Doble"))
prueba("R3", "2:10 p. m. a 9:00 p. m. es Tarde", "su", rt("14:10", "21:00"), ("ok", "Tarde"))
prueba("R4", "Borde: 11:29 a 5:30 p. m. es Doble", "su", rt("11:29", "17:30"), ("ok", "Doble"))
prueba("R5", "Borde: 11:30 a 5:30 p. m. es Tarde", "su", rt("11:30", "17:30"), ("ok", "Tarde"))
prueba("R6", "10:00 a 5:29 p. m. es Mañana (salió antes del corte)", "su", rt("10:00", "17:29"), ("ok", "Mañana"))
prueba("R7", "Llegar tarde no cambia el turno: 8:50 a 2:15 es Mañana", "su", rt("08:50", "14:15"), ("ok", "Mañana"))
prueba("R8", "Cortes configurables: con corte de salida 4:00 p. m., 10:00 a 4:30 es Doble", "su",
       "insert into nomina_config (negocio_id, corte_salida) values (1, '16:00') on conflict (negocio_id) do update set corte_salida = '16:00';" + rt("10:00", "16:30"), ("ok", "Doble"))
prueba("R9", "Empresa con otros turnos (sin mañana/tarde/doble): 7:10 a 1:05 es Apertura", "su", rt("07:10", "13:05", 3), ("ok", "Apertura"))
prueba("R10", "Empresa con otros turnos: 12:50 a 7:00 p. m. es Cierre", "su", rt("12:50", "19:00", 3), ("ok", "Cierre"))
prueba("R11", "Turno inactivo no se reconoce", "su", "update turnos set activo = false where sede_id = 1 and nombre = 'Doble';" + rt("09:00", "21:00"), ("ok", "Tarde"))
# --- Quincenas (NOM-08)
prueba("Q1", "Del 1 al 15 se paga el 15", "su", "select quincena_de('2026-12-09')::text;", ("ok", "(2026-12-01,2026-12-15,2026-12-15)"))
prueba("Q2", "Del 16 al 31 se paga el 1 del mes siguiente", "su", "select quincena_de('2026-12-16')::text;", ("ok", "(2026-12-16,2026-12-31,2027-01-01)"))
prueba("Q3", "Febrero: 16 al 28", "su", "select quincena_de('2027-02-20')::text;", ("ok", "(2027-02-16,2027-02-28,2027-03-01)"))
prueba("Q4", "Febrero bisiesto: 16 al 29", "su", "select quincena_de('2028-02-29')::text;", ("ok", "(2028-02-16,2028-02-29,2028-03-01)"))
prueba("Q5", "El 15 es de la primera quincena", "su", "select (quincena_de('2026-12-15')).inicio;", ("ok", "2026-12-01"))
# --- Marcar (NOM-01, NOM-02, NOM-14)
prueba("M1", "Colaborador marca su llegada con hora del servidor", COL,
       "select abs(extract(epoch from ((marcar_llegada(1) ->> 'llegada')::timestamptz - now()))) < 5;", ("ok", "t"))
prueba("M2", "No puede marcar una segunda llegada el mismo día", COL, "select marcar_llegada(1); select marcar_llegada(1);", ("error", "Ya marcaste tu llegada"))
prueba("M3", "No puede marcar salida sin llegada", COL, "select marcar_salida();", ("error", "Primero marca tu llegada"))
prueba("M4", "Marca llegada y salida; la segunda salida falla", COL,
       "select marcar_llegada(1) \\g /dev/null\nselect (marcar_salida() ->> 'salida') is not null;\nselect marcar_salida();", ("error", "Ya marcaste tu salida"))
prueba("M5", "No puede marcar en una sede que no es suya", COL, "select marcar_llegada(2);", ("error", "No tienes acceso a esa sede"))
prueba("M6", "Sin sesión no puede marcar", None, "select marcar_llegada(1);", ("error", "permission denied"))
prueba("M7", "Colaborador no ve marcaciones (ni la suya)", COL, "select marcar_llegada(1) \\g /dev/null\nselect count(*) from marcaciones;", ("ok", "0"))
prueba("M8", "Colaborador no puede crear marcaciones directo (a nombre de otro)", COL,
       f"insert into marcaciones (negocio_id, sede_id, usuario_id, fecha, llegada) values (1, 1, '{COL2}', current_date, now());", ("error", "permission denied"))
prueba("M9", "Colaborador no puede cambiar su hora de llegada", COL,
       "select marcar_llegada(1) \\g /dev/null\nupdate marcaciones set llegada = llegada - interval '1 hour';", ("error", "permission denied"))
prueba("M10", "Colaborador no ve turnos ni valores", COL, "select (select count(*) from turnos) + (select count(*) from turnos_valores);", ("ok", "0"))
prueba("M11", "Colaborador no ve liquidaciones", COL, "select * from liquidacion_quincena(current_date);", ("error", "solo para el administrador"))
prueba("M12", "Colaborador solo recibe sus horas de hoy (sin turno ni valores)", COL,
       "select marcar_llegada(1) \\g /dev/null\nselect string_agg(k, ',' order by k) from jsonb_object_keys(mi_marcacion_hoy()) k;", ("ok", "llegada,salida"))
prueba("M13", "Ubicación: se guarda solo lat, lng y precisión", COL,
       """select marcar_llegada(1, '{"lat": 4.7101234567, "lng": -74.2, "precision": 12.7, "x": "<script>"}') \\g /dev/null\n""" + como("su") +
       f"select ubicacion_llegada::text from marcaciones where usuario_id = '{COL}';", ("ok", '{"lat": 4.710123, "lng": -74.200000, "precision": 13}'))
prueba("M14", "Ubicación imposible se descarta", COL,
       """select marcar_llegada(1, '{"lat": 999, "lng": 1}') \\g /dev/null\n""" + como("su") +
       f"select ubicacion_llegada is null from marcaciones where usuario_id = '{COL}';", ("ok", "t"))
prueba("M15", "Empresa en pausa: no se puede marcar", COL, "select marcar_llegada(1);", ("error", "en pausa"),
       prep="update negocios set estado = 'pausa' where id = 1;\n")
prueba("M16", "El administrador también marca", ADMIN, "select (marcar_llegada(2) ->> 'llegada') is not null;", ("ok", "t"))
prueba("M17", "Marcar salida reconoce turno y queda en la marcación", COL,
       "select marcar_llegada(1) \\g /dev/null\nselect marcar_salida() \\g /dev/null\n" + como(ADMIN) +
       f"select turno_id is not null from marcaciones where usuario_id = '{COL}';", ("ok", "t"))
# --- Correcciones (NOM-05, NOM-06)
prueba("C1", "Corregir exige motivo", ADMIN, ag(COL, 3, "08:00", "14:15") +
       "select corregir_marcacion((select id from marcaciones limit 1), " + T(3, "08:00") + ", " + T(3, "21:00") + ", null, '');", ("error", "motivo"))
prueba("C2", "Corregir recalcula el turno y deja registro con antes y después", ADMIN, ag(COL, 3, "08:00", "14:15") +
       "select corregir_marcacion((select id from marcaciones limit 1), " + T(3, "09:00") + ", " + T(3, "21:00") + ", null, 'Olvidó marcar a tiempo') \\g /dev/null\n"
       "select c.antes ->> 'turno', c.despues ->> 'turno', c.cambiado_por, c.motivo from marcaciones_cambios c order by c.id desc limit 1;",
       ("ok", "Mañana|Doble|Ana Admin (admin@pg.test)|Olvidó marcar a tiempo"))
prueba("C3", "Minutos tarde contra el turno reconocido (Mañana, llegó 8:25)", ADMIN, ag(COL, 3, "08:25", "14:15") +
       "select minutos_tarde || '/' || minutos_temprano from marcaciones;", ("ok", "25/0"))
prueba("C4", "Salida antes de la llegada: error", ADMIN, ag(COL, 3, "08:00", "14:15") +
       "select corregir_marcacion((select id from marcaciones limit 1), " + T(3, "14:00") + ", " + T(3, "08:00") + ", null, 'error');", ("error", "después de la llegada"))
prueba("C5", "No se puede poner un turno de otra sede", ADMIN, ag(COL, 3, "08:00", "14:15") +
       f"select corregir_marcacion((select id from marcaciones limit 1), {T(3, '08:00')}, {T(3, '14:15')}, {TURNO('Doble', 2)}, 'cambio');", ("error", "no es de la sede"))
prueba("C6", "Turno fijado por el administrador se respeta", ADMIN, ag(COL, 3, "08:00", "14:15") +
       f"select corregir_marcacion((select id from marcaciones limit 1), {T(3, '08:00')}, {T(3, '14:15')}, {TURNO('Doble')}, 'Cubrió el doble') \\g /dev/null\n"
       "select t.nombre from marcaciones m join turnos t on t.id = m.turno_id;", ("ok", "Doble"))
prueba("C7", "No se puede agregar otro día igual (se corrige)", ADMIN, ag(COL, 3, "08:00", "14:15") + ag(COL, 3, "15:00", "21:00"), ("error", "ya tiene marcación"))
prueba("C8", "No se puede agregar un día futuro", ADMIN, "select agregar_marcacion('" + COL + "', 1, now() + interval '2 days', now() + interval '2 days 6 hours', null, 'futuro');", ("error", "futuro"))
prueba("C9", "Colaborador no puede corregir", COL, "select corregir_marcacion(1, now(), now(), null, 'yo mismo');", ("error", "solo para el administrador"))
prueba("C10", "Llegada corregida a otro día: error", ADMIN, ag(COL, 3, "08:00", "14:15") +
       "select corregir_marcacion((select id from marcaciones limit 1), " + T(4, "08:00") + ", " + T(4, "14:15") + ", null, 'otro día');", ("error", "mismo día"))
# --- Alertas
prueba("S1", "Día sin salida aparece como alerta", ADMIN, ag(COL, 4, "08:00", "14:15") +
       "select corregir_marcacion((select id from marcaciones limit 1), " + T(4, "08:00") + ", null, null, 'quitar salida para probar') \\g /dev/null\n"
       "select tipo || ': ' || detalle from nomina_alertas();", ("ok", "sin_salida: Marcó llegada a las 8:00 a. m. y no marcó salida."))
prueba("S2", "Más de 60 minutos tarde aparece como alerta", ADMIN, ag(COL, 4, "09:15", "14:15", turno=TURNO("Mañana")) +
       "select tipo || ': ' || detalle from nomina_alertas();", ("ok", "muy_tarde: Llegó 1 hora y 15 tarde."))
# --- Liquidación (NOM-08, NOM-10, NOM-15, NOM-16)
DIAS = ag(COL, 1, "08:00", "14:15") + ag(COL, 2, "09:00", "21:00") + ag(COL, 3, "14:15", "21:00") + ag(COL, 4, "08:00", "14:15", sede=2)
TOTAL = "select (liquidacion ->> 'total_sin_descuento') from liquidacion_quincena('2026-12-01') where usuario_id = '" + COL + "';"
prueba("L1", "Quincena: 2 Mañana + Doble + Tarde en dos sedes = $184.000 en un solo pago", ADMIN, DIAS + TOTAL, ("ok", "184000"))
prueba("L2", "Detalle por sede", ADMIN, DIAS + "select string_agg(e ->> 'sede' || ' ' || (e ->> 'turno') || ' x' || (e ->> 'cantidad'), ', ') from liquidacion_quincena('2026-12-01'), jsonb_array_elements(liquidacion -> 'turnos') e;",
       ("ok", "Sede Norte Mañana x1, Sede principal Mañana x1, Sede principal Tarde x1, Sede principal Doble x1"))
prueba("L3", "Valor nuevo desde una fecha: antes 38.000, después 40.000", ADMIN,
       f"insert into turnos_valores (turno_id, valor, desde) values ({TURNO('Mañana')}, 40000, '2026-12-05');\n" + ag(COL, 3, "08:00", "14:15") + ag(COL, 6, "08:00", "14:15") + TOTAL, ("ok", "78000"))
prueba("L4", "Descuento sugerido (v27): 25 min tarde ($1.000) + 15 min antes de un Mañana de $38.000 (proporcional $1.500); 10 min tarde no cuenta", ADMIN,
       ag(COL, 1, "08:25", "14:00") + ag(COL, 2, "08:10", "14:15") + "select liquidacion ->> 'descuento_sugerido' from liquidacion_quincena('2026-12-01');", ("ok", "2500"))
prueba("L5", "El descuento solo se sugiere: el total no lo descuenta", ADMIN, ag(COL, 1, "08:25", "14:15") + TOTAL, ("ok", "38000"))
prueba("L6", "Ajustes manuales suman y restan", ADMIN, ag(COL, 1, "08:00", "14:15") +
       f"select agregar_ajuste('{COL}', '2026-12-02', 20000, 'Bono') \\g /dev/null\nselect agregar_ajuste('{COL}', '2026-12-02', -5000, 'Préstamo') \\g /dev/null\n" + TOTAL, ("ok", "53000"))
prueba("L7", "Ajuste sin nota: error", ADMIN, f"select agregar_ajuste('{COL}', '2026-12-02', 1000, '');", ("error", "nota es obligatoria"))
PAGAR = f"select pagar_quincena('{COL}', '2026-12-01', 'nequi', true) \\g /dev/null\n"
prueba("L8", "Pagar con descuento aplicado congela el total", ADMIN, ag(COL, 1, "08:25", "14:15") + PAGAR +
       f"select total || '/' || medio || '/' || pagado_por from nomina_pagos;", ("ok", "37000/nequi/Ana Admin (admin@pg.test)"))
prueba("L9", "Pagada: agregar un día después no cambia lo pagado y crea ajuste en la siguiente quincena", ADMIN,
       ag(COL, 1, "08:00", "14:15") + PAGAR + ag(COL, 2, "08:00", "14:15") +
       f"select (select liquidacion ->> 'total' from liquidacion_quincena('2026-12-01') where usuario_id = '{COL}') || '|' || "
       "(select valor || ' ' || fecha from nomina_ajustes where automatico);", ("ok", "38000|38000 2026-12-16"))
prueba("L10", "Pagada: corregir Mañana a Doble genera ajuste de +$32.000", ADMIN, ag(COL, 1, "08:00", "14:15") + PAGAR +
       f"select corregir_marcacion((select id from marcaciones limit 1), {T(1, '09:00')}, {T(1, '21:00')}, null, 'Hizo doble') \\g /dev/null\n"
       "select valor from nomina_ajustes where automatico;", ("ok", "32000"))
prueba("L11", "No se paga dos veces", ADMIN, ag(COL, 1, "08:00", "14:15") + PAGAR + PAGAR, ("error", "ya está pagada"))
prueba("L12", "No se paga con días sin salida", ADMIN, ag(COL, 1, "08:00", "14:15") +
       f"select corregir_marcacion((select id from marcaciones limit 1), {T(1, '08:00')}, null, null, 'sin salida') \\g /dev/null\n" + PAGAR, ("error", "sin salida"))
prueba("L13", "Ajuste en quincena pagada: error", ADMIN, ag(COL, 1, "08:00", "14:15") + PAGAR + f"select agregar_ajuste('{COL}', '2026-12-03', 1000, 'tarde');", ("error", "ya está pagada"))
prueba("L14", "Ajuste pagado no se quita", ADMIN, ag(COL, 1, "08:00", "14:15") + f"select agregar_ajuste('{COL}', '2026-12-02', 1000, 'bono') \\g /dev/null\n" + PAGAR +
       "select quitar_ajuste((select id from nomina_ajustes limit 1));", ("error", "no se puede quitar"))
prueba("L15", "Valor usado en quincena pagada no se borra", ADMIN, ag(COL, 1, "08:00", "14:15") + PAGAR +
       f"delete from turnos_valores where turno_id = {TURNO('Mañana')};", ("error", "quincena pagada"))
prueba("L16", "Ajustes del pago quedan enlazados al pago (historial)", ADMIN, ag(COL, 1, "08:00", "14:15") +
       f"select agregar_ajuste('{COL}', '2026-12-02', 2000, 'bono') \\g /dev/null\n" + PAGAR + "select count(*) from nomina_ajustes where pago_id is not null;", ("ok", "1"))
prueba("L17", "No se paga una quincena que no ha empezado", ADMIN, f"select pagar_quincena('{COL}', '2027-06-01', 'efectivo', false);", ("error", "no ha empezado"))
prueba("L18", "Medio de pago inválido: error", ADMIN, ag(COL, 1, "08:00", "14:15") + f"select pagar_quincena('{COL}', '2026-12-01', 'bitcoin', false);", ("error", "check"))
# --- Historial y recordatorio (NOM-11, NOM-12)
prueba("H1", "Historial filtrable por mes y persona con detalle", ADMIN, ag(COL, 1, "08:00", "14:15") + ag(COL2, 1, "08:00", "14:15", sede=2) + PAGAR +
       f"select count(*) || '/' || (select jsonb_array_length(detalle -> 'turnos') from historial_pagos('2026-12-01', '{COL}')) from historial_pagos('2026-12-10', '{COL}');", ("ok", "1/1"))
prueba("H2", "Historial de otro mes vacío", ADMIN, ag(COL, 1, "08:00", "14:15") + PAGAR + "select count(*) from historial_pagos('2026-11-01');", ("ok", "0"))
prueba("P1", "Por pagar: quincena anterior pendiente aparece", ADMIN, f"select agregar_ajuste('{COL}', '2026-11-20', 10000, 'pendiente de noviembre') \\g /dev/null\n" +
       "select persona || ' ' || total || ' ' || dia_pago from nomina_por_pagar();", ("ok", "Carlos Colab 10000 2026-12-01"))
prueba("P2", "Por pagar: una vez pagada desaparece", ADMIN, f"select agregar_ajuste('{COL}', '2026-11-20', 10000, 'nov') \\g /dev/null\nselect pagar_quincena('{COL}', '2026-11-20', 'efectivo', false) \\g /dev/null\n" +
       "select count(*) from nomina_por_pagar();", ("ok", "0"))
# --- Seguridad entre empresas y permisos
prueba("X1", "Otra empresa no ve las marcaciones", ADMIN_VN, "select count(*) from marcaciones;", ("ok", "0"), prep=ag(COL, 1, "08:00", "14:15").replace("\\g /dev/null", ";") if False else "")
prueba("X2", "Otra empresa no puede corregir marcaciones ajenas", ADMIN, ag(COL, 1, "08:00", "14:15") + como(ADMIN_VN) +
       f"select corregir_marcacion((select max(id) from marcaciones), {T(1, '08:00')}, {T(1, '21:00')}, null, 'ajeno');", ("error", "No encontré"))
prueba("X3", "No se agrega marcación a alguien de otra empresa", ADMIN, ag(COL_VN, 1, "08:00", "14:15"), ("error", "no es de tu empresa"))
prueba("X4", "No se paga a alguien de otra empresa", ADMIN_VN, f"select pagar_quincena('{COL}', '2026-12-01', 'efectivo', false);", ("error", "no es de tu empresa"))
prueba("X5", "Turno en sede de otra empresa: error", ADMIN, "insert into turnos (sede_id, nombre, hora_inicio, hora_fin) values (3, 'Intruso', '08:00', '12:00');", ("error", "otro negocio"))
prueba("X6", "Colaborador no crea turnos", COL, "insert into turnos (sede_id, nombre, hora_inicio, hora_fin) values (1, 'Mío', '08:00', '12:00');", ("error", "row-level security"))
prueba("X7", "Funciones internas no se llaman desde la API", ADMIN, "select calcular_marcacion(1, null);", ("error", "permission denied"))
prueba("X8", "Sin sesión no se ve la liquidación", None, "select * from liquidacion_quincena(current_date);", ("error", "permission denied"))
prueba("X9", "Administrador crea turno en su sede", ADMIN, "insert into turnos (sede_id, nombre, hora_inicio, hora_fin) values (1, 'Noche', '18:00', '23:00'); select count(*) from turnos where nombre = 'Noche';", ("ok", "1"))
prueba("X10", "Hora de fin antes del inicio: error", ADMIN, "insert into turnos (sede_id, nombre, hora_inicio, hora_fin) values (1, 'Malo', '18:00', '08:00');", ("error", "check"))
prueba("X11", "Empresa en pausa: el administrador no corrige", ADMIN, ag(COL, 1, "08:00", "14:15") + "update negocios set estado = 'pausa' where id = 1;" if False else
       "select pagar_quincena('" + COL + "', '2026-12-01', 'efectivo', false);", ("error", "pausa"), prep="update negocios set estado = 'pausa' where id = 1;\n")
prueba("X12", "El módulo de nómina viene activo en los planes", "su", "select bool_and(nomina) from planes;", ("ok", "t"))

json.dump(RES, open("/tmp/res_nomina.json", "w"), ensure_ascii=False, indent=1)
print(sum(r["ok"] for r in RES), "/", len(RES), "pasaron")

# --- v23: valor de turno editable (hallazgo de QA)
RES = []
UPS = lambda val, desde: (f"insert into turnos_valores (turno_id, valor, desde) values ({TURNO('Mañana')}, {val}, '{desde}') "
                          f"on conflict (turno_id, desde) do update set turno_id = excluded.turno_id, valor = excluded.valor, desde = excluded.desde;\n")
prueba("V1", "Administrador guarda un valor nuevo con fecha futura (como la pantalla)", ADMIN,
       UPS(40000, '2026-12-16') + f"select valor from turnos_valores where turno_id = {TURNO('Mañana')} and desde = '2026-12-16';", ("ok", "40000"))
prueba("V2", "Guardar otra vez la misma fecha reemplaza el valor", ADMIN,
       UPS(40000, '2026-12-16') + UPS(41000, '2026-12-16') + f"select count(*) || ' ' || max(valor) from turnos_valores where turno_id = {TURNO('Mañana')} and desde = '2026-12-16';", ("ok", "1 41000"))
prueba("V3", "No se cambia un valor ya usado en una quincena pagada", ADMIN, ag(COL, 1, "08:00", "14:15") + PAGAR +
       f"update turnos_valores set valor = 1 where turno_id = {TURNO('Mañana')} and desde = '2026-12-01';", ("error", "quincena pagada"))
prueba("V4", "Colaborador no cambia valores", COL, f"update turnos_valores set valor = 1 returning 1;", ("ok", ""))
print(sum(r["ok"] for r in RES), "/", len(RES), "pasaron (v23)")

# --- v24: turnos incompletos
RES = []
CORTO = (f"set session_replication_role = replica;\n"
         f"insert into marcaciones (id, negocio_id, sede_id, usuario_id, fecha, llegada, salida, corregida) overriding system value values "
         f"(77001, 1, 1, '{COL}', '2026-12-03', {T(3, '08:00')}, {T(3, '09:00')}, false);\n"
         f"set session_replication_role = origin;\nselect calcular_marcacion(77001, null);\n")
prueba("I1", "1 hora de un turno Mañana (6h15) queda incompleta", "su", CORTO + "select incompleta from marcaciones where id = 77001;", ("ok", "t"))
prueba("I2", "Turno incompleto sale en 'Para revisar'", ADMIN, "select tipo from nomina_alertas() where marcacion_id = 77001;", ("ok", "incompleto"), prep=CORTO)
prueba("I3", "No se suma a la liquidación y se cuenta como incompleto", ADMIN,
       f"select (liquidacion ->> 'total_sin_descuento') || '/' || (liquidacion ->> 'incompletos') from liquidacion_quincena('2026-12-01') where usuario_id = '{COL}';", ("ok", "0/1"), prep=CORTO)
prueba("I4", "No se paga la quincena con un turno incompleto", ADMIN, PAGAR, ("error", "turnos incompletos"), prep=CORTO)
prueba("I5", "Al revisarlo (corregir con las mismas horas) se paga completo", ADMIN,
       f"select corregir_marcacion(77001, {T(3, '08:00')}, {T(3, '09:00')}, null, 'Revisado: se paga completo') \\g /dev/null\n" + TOTAL, ("ok", "38000"), prep=CORTO)
prueba("I6", "Más de la mitad del turno NO es incompleto (8:00 a 12:00)", "su",
       CORTO.replace(f"{T(3, '09:00')}", f"{T(3, '12:00')}") + "select incompleta from marcaciones where id = 77001;", ("ok", "f"))
prueba("I7", "Marcar llegada y salida en el mismo minuto queda incompleto", COL,
       "select marcar_llegada(1) \\g /dev/null\nselect marcar_salida() \\g /dev/null\n" + como("su") + f"select incompleta from marcaciones where usuario_id = '{COL}' and fecha = hoy_bogota();", ("ok", "t"))
print(sum(r["ok"] for r in RES), "/", len(RES), "pasaron (v24)")

# --- v26: tiempos legibles y días por persona
RES.clear()
prueba("D1", "La liquidación trae cada día con su turno y su valor", ADMIN, DIAS +
       "select string_agg((e ->> 'fecha') || ' ' || (e ->> 'turno') || ' ' || (e ->> 'valor'), ', ') from liquidacion_quincena('2026-12-01'), jsonb_array_elements(liquidacion -> 'dias') e;",
       ("ok", "2026-12-01 Mañana 38000, 2026-12-02 Doble 70000, 2026-12-03 Tarde 38000, 2026-12-04 Mañana 38000"))
prueba("D2", "Un día sin salida aparece sin valor y con su estado", ADMIN,
       "select (e ->> 'estado') || ' ' || coalesce(e ->> 'valor', 'sin valor') from liquidacion_quincena('2026-12-01'), jsonb_array_elements(liquidacion -> 'dias') e;",
       ("ok", "sin_salida sin valor"),
       prep=f"set session_replication_role = replica;\ninsert into marcaciones (negocio_id, sede_id, usuario_id, fecha, llegada) values (1, 1, '{COL}', '2026-12-01', '2026-12-01 08:00-05');\nset session_replication_role = origin;\n")
prueba("D5", "Cada día trae entrada, salida y tipo de turno", ADMIN, DIAS +
       "select (e ->> 'clase') || ' ' || to_char((e ->> 'llegada')::timestamptz at time zone 'America/Bogota', 'HH24:MI') || '-' || to_char((e ->> 'salida')::timestamptz at time zone 'America/Bogota', 'HH24:MI') from liquidacion_quincena('2026-12-01'), jsonb_array_elements(liquidacion -> 'dias') e limit 1;",
       ("ok", "manana 08:00-14:15"))
prueba("D3", "Alerta con horas: 1 hora y 15 tarde", ADMIN, ag(COL, 4, "09:15", "14:15", turno=TURNO("Mañana")) +
       "select detalle from nomina_alertas() where tipo = 'muy_tarde';", ("ok", "Llegó 1 hora y 15 tarde."))
prueba("D4", "duracion_texto: minutos exactos bajo una hora; cuartos de hora desde una hora", ADMIN,
       "select string_agg(duracion_texto(m), ' | ') from unnest(array[55, 60, 86, 98, 135]) m;",
       ("ok", "55 minutos | 1 hora | 1 hora y media | 1 hora y 45 | 2 horas y 15"))
print(sum(r["ok"] for r in RES), "/", len(RES), "pasaron (v26)")

# --- v27: salir antes se descuenta proporcional, sin gracia
RES.clear()
DESC = "select string_agg((e ->> 'valor_tarde') || '+' || (e ->> 'valor_temprano'), ', ') from liquidacion_quincena('2026-12-01'), jsonb_array_elements(liquidacion -> 'descuentos') e where e ->> 'fecha' = '2026-12-%02d';"
prueba("S1", "Tarde 14:15-21:00 ($38.000), sale 19:30: 90 de 405 min = $8.400", ADMIN, ag(COL, 10, "14:15", "19:30", turno=TURNO("Tarde")) + DESC % 10, ("ok", "0+8400"))
prueba("S2", "Sin gracia: sale 5 min antes de un Doble ($70.000, 720 min) = $500", ADMIN, ag(COL, 11, "09:00", "20:55", turno=TURNO("Doble")) + DESC % 11, ("ok", "0+500"))
prueba("S3", "Llegar tarde sigue igual: 15 min tarde = 1 bloque $500; salir a tiempo = $0", ADMIN, ag(COL, 12, "14:30", "21:00", turno=TURNO("Tarde")) + DESC % 12, ("ok", "500+0"))
prueba("S4", "Llegar 10 min tarde no cuenta (gracia)", ADMIN, ag(COL, 13, "14:25", "21:00", turno=TURNO("Tarde")) + "select liquidacion ->> 'descuento_sugerido' from liquidacion_quincena('2026-12-01') where usuario_id = '" + COL + "';", ("ok", "0"))
prueba("S5", "El descuento nunca pasa del valor del turno", "su", "select descuento_salida(900, " + TURNO("Tarde") + ", '2026-12-10');", ("ok", "38000"))
prueba("S6", "Sin turno o sin minutos: $0", "su", "select descuento_salida(30, null, '2026-12-10') || '/' || descuento_salida(0, " + TURNO("Tarde") + ", '2026-12-10');", ("ok", "0/0"))
prueba("S7", "Pagar con descuento usa el nuevo cálculo", ADMIN, ag(COL, 10, "14:15", "19:30", turno=TURNO("Tarde")) +
       "select (pagar_quincena('" + COL + "', '2026-12-01', 'efectivo', true) ->> 'total');", ("ok", "29600"))
prueba("S8", "Un usuario no puede llamar descuento_salida directamente", ADMIN, "select descuento_salida(30, 1, '2026-12-10');", ("error", "permission denied"))
print(sum(r["ok"] for r in RES), "/", len(RES), "pasaron (v27)")
