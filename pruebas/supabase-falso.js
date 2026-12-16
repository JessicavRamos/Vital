// Supabase falso en memoria para las pruebas automáticas (no toca tu base real).
// Las pruebas lo cargan en lugar de la librería de Supabase.
// Parámetros en la dirección: ?empleado (entra como colaborador), ?sinsesion, ?muchas (1.200 mascotas extra),
// ?dalu (la usuaria es de DALU), ?sinnegocio (su usuario no tiene negocio), ?negocio=slug (negocio del visitante),
// ?dossedes (Pet Garden con 2 sedes), ?basico (Pet Garden en plan Esencial), ?pagopendiente / ?pagovencido / ?pagoreciente / ?renuevapronto (estado de la renovación), ?mesvacio (resumen del mes en ceros), ?sinrecordatorios / ?sinreportes (plan sin ese módulo),
// ?pausado (DALU finalizó a Pet Garden: sin acceso), ?pausa (Pet Garden en pausa: solo lectura).
// Renovación: ?pagomanana (mañana), ?pagohoy (hoy), ?pagodia2 (hace 2 días), ?pagodia4 (hace 4 días, último día).
// Multinegocio: las filas con negocio_id se filtran como lo hace la base (RLS) cuando hay sesión.
(function () {
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const dia = (n) => { const d = new Date(hoy + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const T = {
    razas: [
      { id: 1, nombre: "Criollo", especie: "perro", precio_bano: 30000, precio_corte: 35000, precio_corte_bano: 50000, recargo_medicado: 8000, precio_unas: 10000 },
      { id: 2, nombre: "Persa", especie: "gato", precio_bano: 40000, precio_corte: 45000, precio_corte_bano: 60000, recargo_medicado: 8000 },
    ],
    tipos_servicio: [{ id: 1, nombre: "Baño", grupo_id: 1 }, { id: 2, nombre: "Corte", grupo_id: 1 }, { id: 3, nombre: "Corte y baño", grupo_id: 1 }, { id: 4, nombre: "Uñas", grupo_id: 2 }],
    grupos_recordatorio: [{ id: 1, nombre: "Spa", frecuencia_dias: 30 }, { id: 2, nombre: "Uñas", frecuencia_dias: 30 }],
    guias: [{ id: 1, nombre: "#7", descripcion: null }, { id: 2, nombre: "#10", descripcion: null }],
    clientes: [
      { id: 1, nombre: "Ana", telefono: "3001234567", telefono2: "3159998877", notas: null, activo: true },
      { id: 2, nombre: "Carlos", telefono: "3105556677", telefono2: null, notas: null, activo: true },
    ],
    mascotas_resumen: [
      { mascota_id: 1, mascota: "Luna", especie: "perro", raza: "Criollo", raza_id: 1, cliente_id: 1, cliente: "Ana", telefono: "3001234567", telefono2: "3159998877", visitas: 7, ultima_visita: dia(-35), activo: true, descripcion_corte: "Guía 7" },
      { mascota_id: 2, mascota: "Simba", especie: "gato", raza: "Persa", raza_id: 2, cliente_id: 1, cliente: "Ana", telefono: "3001234567", telefono2: "3159998877", visitas: 2, ultima_visita: dia(-40), activo: true },
      { mascota_id: 3, mascota: "Rocky", especie: "perro", raza: null, raza_id: null, cliente_id: 2, cliente: "Carlos", telefono: "3105556677", telefono2: null, visitas: 0, ultima_visita: null, activo: true },
    ],
    historial: [],
    servicios: [],
    citas: [],
    agenda: [],
    pendientes: [
      { mascota_id: 1, cliente_id: 1, mascota: "Luna", especie: "perro", cliente: "Ana", telefono: "3001234567", grupo: "Spa", ultima_fecha: dia(-35), dias_de_retraso: 5 },
      { mascota_id: 2, cliente_id: 1, mascota: "Simba", especie: "gato", cliente: "Ana", telefono: "3001234567", grupo: "Spa", ultima_fecha: dia(-40), dias_de_retraso: 10 },
    ],
    // ?escritohace8: a Luna le escribieron por WhatsApp hace 8 días y no agendó (sigue fuera de la lista)
    pendientes_descartados: location.search.includes("escritohace") ? [{ id: 900, negocio_id: 1, mascota_id: 1, grupo: "Spa", ultima_fecha: dia(-35), motivo: "whatsapp",
      creado_en: dia(location.search.includes("escritohace8") ? -8 : -3) + "T15:00:00Z", creado_por: "Jessica (a@b.co)" }] : [],
    servicios_anulados: [],
    planes: [
      { id: "basico", nombre: "Esencial", orden: 1, precio_mensual: 80000, max_sedes: 1, max_usuarios: 3, recordatorios: true, reportes: true, respaldo: true, historia_clinica: false, nomina: true },
      { id: "profesional", nombre: "Profesional", orden: 2, precio_mensual: 120000, max_sedes: 2, max_usuarios: 8, recordatorios: true, reportes: true, respaldo: true, historia_clinica: true, nomina: true },
      { id: "premium", nombre: "Premium", orden: 3, precio_mensual: 180000, max_sedes: 5, max_usuarios: 20, recordatorios: true, reportes: true, respaldo: true, historia_clinica: true, nomina: true },
    ],
    negocios: [
      { id: 1, nombre: "Pet Garden", slug: "petgarden", activo: !location.search.includes("pausado"),
        estado: location.search.includes("pausado") ? "finalizada" : /[?&]pausa(&|$)/.test(location.search) ? "pausa" : "activo", creado_en: "2026-10-01T15:00:00Z",
        plan_id: location.search.includes("basico") ? "basico" : "premium" },
      { id: 2, nombre: "Vet Norte", slug: "vet-norte", activo: true, creado_en: "2026-10-20T15:00:00Z", plan_id: "basico" },
    ],
    sedes: [
      { id: 1, negocio_id: 1, nombre: "Sede principal", activo: true, creado_en: "2026-10-01T15:00:00Z" },
      ...(location.search.includes("dossedes") ? [{ id: 2, negocio_id: 1, nombre: "Sede Norte", activo: true, creado_en: "2026-10-25T15:00:00Z" }] : []),
      { id: 3, negocio_id: 2, nombre: "Sede principal", activo: true, creado_en: "2026-10-20T15:00:00Z" },
    ],
    usuarios_sedes: [{ usuario_id: "u1", sede_id: 1 }, { usuario_id: "u2", sede_id: 1 }],
    precios_sede: [],
    invitaciones: [{ correo: "nuevo@vetnorte.co", rol: "empleado", negocio_id: 2, creado_en: "2026-10-22T15:00:00Z" }],
    pagos: [
      { id: 1, negocio_id: 1, fecha: dia(-50), valor: 80000, nota: "Septiembre 2026", proximo_pago: dia(-20) },
      { id: 2, negocio_id: 1, fecha: location.search.includes("pagoreciente") ? dia(-2) : dia(-21), valor: 80000, nota: "Octubre 2026",
        proximo_pago: location.search.includes("pagopendiente") ? dia(-3) : location.search.includes("pagovencido") ? dia(-8)
          : location.search.includes("renuevapronto") || location.search.includes("pagomanana") ? dia(1)
          : location.search.includes("pagohoy") ? dia(0) : location.search.includes("pagodia2") ? dia(-2) : location.search.includes("pagodia4") ? dia(-4)
          : location.search.includes("pagoreciente") ? dia(28) : dia(10) },
      { id: 3, negocio_id: 2, fecha: dia(-40), valor: 95000, nota: "Pago de Vet Norte", proximo_pago: dia(-10) },
    ],
    perfiles: [
      { id: 'u1', correo: 'a@b.co', nombre: 'Jessica', rol: (location.search.includes('empleado') ? 'empleado' : 'administrador'), creado_en: '2026-10-01T15:00:00Z',
        negocio_id: location.search.includes('sinnegocio') ? null : 1 },
      { id: 'u2', correo: 'andres@x.co', nombre: 'Andrés', rol: 'empleado', creado_en: '2026-10-10T15:00:00Z', negocio_id: 1 },
      { id: 'u3', correo: 'otra@vetnorte.co', nombre: 'Laura', rol: 'administrador', creado_en: '2026-10-20T15:00:00Z', negocio_id: 2 },
    ],
    ultima_guia: [{ mascota_id: 1, guia_id: 1, guia: "#7", fecha: dia(-35) }],
    precios_sugeridos: [{ mascota_id: 1, tipo_id: 1, precio_sugerido: 40000, origen: "mascota", recargo_medicado: null },
      { mascota_id: 1, tipo_id: 3, sede_id: 1, precio_sugerido: 65000, origen: "raza", recargo_medicado: null }],
    videos: [
      { id: 1, especie: "perro", categoria: "Comida", titulo: "Croquetas premium", archivo: null, youtube_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", activo: true },
      { id: 2, especie: "perro", categoria: "Juguetes", titulo: "Pelota mordedora", archivo: null, youtube_url: "https://youtu.be/dQw4w9WgXcQ", activo: true },
      { id: 3, especie: "perro", categoria: "Comida", titulo: "Snack dental", archivo: null, youtube_url: "https://www.youtube.com/shorts/dQw4w9WgXcQ", activo: false },
      { id: 4, especie: "gato", categoria: "Arena", titulo: "Arena aglomerante", archivo: null, youtube_url: "https://youtu.be/dQw4w9WgXcQ" },
      { id: 5, especie: "perro", categoria: "Comida", titulo: "Solo de Vet Norte", archivo: null, youtube_url: "https://youtu.be/dQw4w9WgXcQ", activo: true, negocio_id: 2 },
    ],
  };
  // 12 servicios de Luna y 2 de Simba
  let sid = 1, cid = 1;
  for (let i = 0; i < 12; i++) {
    const f = dia(-35 - i * 30);
    T.citas.push({ id: cid, fecha_hora: f + "T15:30:00.000Z", estado: "realizada" });
    T.servicios.push({ id: sid, cita_id: cid, tipo_id: 1, fecha: f, guia_id: 1, precio_cobrado: 40000, medicado: i === 0, recargo_medicado: i === 0 ? 8000 : null, notas: null });
    T.historial.push({ id: sid, mascota_id: 1, cliente_id: 1, mascota: "Luna", servicio: "Baño", fecha: f, guia: "#7", precio_cobrado: i === 0 ? 48000 : 40000, medicado: i === 0, notas: null });
    sid++; cid++;
  }
  for (let i = 0; i < 2; i++) {
    const f = dia(-40 - i * 30);
    T.historial.push({ id: sid, mascota_id: 2, cliente_id: 1, mascota: "Simba", servicio: "Corte", fecha: f, guia: null, precio_cobrado: 45000, medicado: false });
    T.servicios.push({ id: sid, cita_id: null, tipo_id: 2, fecha: f, precio_cobrado: 45000 });
    sid++;
  }
  // Citas de hoy
  T.agenda.push(
    { id: 100, fecha_hora: hoy + "T14:00:00.000Z", mascota_id: 1, mascota: "Luna", especie: "perro", cliente: "Ana", telefono: "3001234567", telefono2: "3159998877", servicio: "Baño", tipo_id: 1, estado: "pendiente", precio_acordado: 40000, medicado: false },
    { id: 101, fecha_hora: hoy + "T16:00:00.000Z", mascota_id: 3, mascota: "Rocky", especie: "perro", cliente: "Carlos", telefono: "3105556677", servicio: "Corte", tipo_id: 2, estado: "realizada", precio_cobrado: 35000, medicado: false, guia: "#10" },
    { id: 102, fecha_hora: hoy + "T18:00:00.000Z", mascota_id: 2, mascota: "Simba", especie: "gato", cliente: "Ana", telefono: "3001234567", servicio: "Corte y baño", tipo_id: 3, estado: "cancelada", precio_acordado: 60000 },
  );
  T.citas.push({ id: 100, estado: "pendiente" }, { id: 101, estado: "realizada" }, { id: 102, estado: "cancelada" });
  // ?conagendada: Simba ya tiene una cita de Spa en 2 días (no debe salir en "A quién buscar")
  if (location.search.includes("conagendada")) T.citas.push({ id: 103, mascota_id: 2, tipo_id: 1, estado: "pendiente", fecha_hora: dia(2) + "T15:00:00.000Z" });
  T.servicios.push({ id: 500, cita_id: 101, tipo_id: 2, fecha: hoy, precio_cobrado: 35000 });
  T.historial.push({ id: 500, mascota_id: 3, cliente_id: 2, mascota: "Rocky", servicio: "Corte", fecha: hoy, precio_cobrado: 35000 });
  if (location.search.includes("muchas")) {
    for (let i = 0; i < 1200; i++) T.mascotas_resumen.push({ mascota_id: 1000 + i, mascota: "Extra " + String(i).padStart(4, "0"), especie: "perro", raza: "Criollo", raza_id: 1, cliente_id: 2, cliente: "Carlos", telefono: "3105556677", visitas: 0, ultima_visita: null, activo: true });
  }
  // ?xss: nombres con código malicioso; la página debe mostrarlos como texto, nunca ejecutarlos.
  if (location.search.includes("xss")) {
    const malo = '<img src=x onerror="window.__xss=1">';
    T.clientes[0].nombre = "Ana " + malo; T.mascotas_resumen[0].mascota = "Luna " + malo; T.mascotas_resumen[0].cliente = "Ana " + malo;
    T.pendientes[0].mascota = "Luna " + malo; T.razas[0].nombre = "Criollo " + malo; T.negocios[0].nombre = "Pet " + malo; T.perfiles[1].nombre = "Andrés " + malo; if (T.agenda[0]) { T.agenda[0].mascota = "Luna " + malo; T.agenda[0].cliente = "Ana " + malo; }
  }

  // ---------- Nómina (v20) ----------
  // ?sinnomina (la base aún no tiene la nómina), ?yamarque (Jessica ya marcó llegada hoy), ?sinsalida (Andrés dejó un día sin salida),
  // ?diadepago (hay una quincena anterior por pagar: sale el aviso en Hoy), ?sinnominaplan (plan sin el módulo)
  const sinNomina = location.search.includes("sinnomina");
  const finMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dd = (n) => String(n).padStart(2, "0");
  const quincena = (f) => {
    const [a, m, d] = f.split("-").map(Number); const mes = `${a}-${dd(m)}`;
    if (d <= 15) return { inicio: `${mes}-01`, fin: `${mes}-15`, dia_pago: `${mes}-15` };
    return { inicio: `${mes}-16`, fin: `${mes}-${finMes(a, m)}`, dia_pago: m === 12 ? `${a + 1}-01-01` : `${a}-${dd(m + 1)}-01` };
  };
  const sumar = (f, n) => { const x = new Date(f + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const qActual = quincena(hoy), qAnterior = quincena(sumar(qActual.inicio, -1));
  const hora = (f, h) => `${f}T${h}:00-05:00`;
  T.nomina_config = [{ negocio_id: 1, corte_llegada: "11:30:00", corte_salida: "17:30:00", gracia_min: 10, bloque_min: 10, valor_bloque: 500, alerta_tarde_min: 60 }];
  T.turnos = [];
  T.turnos_valores = [];
  T.sedes.filter((x) => x.negocio_id === 1).forEach((sd, i) => [["Mañana", "manana", "08:00:00", "14:15:00", 38000], ["Tarde", "tarde", "14:15:00", "21:00:00", 38000], ["Doble", "doble", "09:00:00", "21:00:00", 70000]]
    .forEach(([nombre, clase, ini, fin, valor], j) => {
      const id = 10 * (i + 1) + j + 1;
      T.turnos.push({ id, negocio_id: 1, sede_id: sd.id, nombre, clase, hora_inicio: ini, hora_fin: fin, activo: true, orden: j + 1 });
      T.turnos_valores.push({ id: id * 10, negocio_id: 1, turno_id: id, valor, desde: "2026-01-01", creado_por: "DALU" });
    }));
  T.marcaciones = [];
  T.marcaciones_cambios = [];
  T.nomina_pagos = [];
  T.nomina_ajustes = [];
  const marc = (usuario, fecha, lle, sal, turnoId, extra = {}) => T.marcaciones.push({ id: T.marcaciones.length + 1, negocio_id: 1, sede_id: 1, usuario_id: usuario, fecha,
    llegada: hora(fecha, lle), salida: sal ? hora(fecha, sal) : null, turno_id: sal ? turnoId : null, minutos_tarde: 0, minutos_temprano: 0,
    ubicacion_llegada: { lat: 4.71, lng: -74.07, precision: 15 }, ubicacion_salida: null, corregida: false, ...extra });
  marc("u2", qActual.inicio, "08:00", "14:15", 11);
  marc("u2", sumar(qActual.inicio, 1), "09:00", "21:00", 13);
  marc("u2", sumar(qActual.inicio, 2), "08:25", "14:15", 11, { minutos_tarde: 25 });
  marc("u1", qActual.inicio, "14:15", "21:00", 12);
  marc("u2", qAnterior.inicio, "08:00", "14:15", 11);
  if (location.search.includes("sinsalida")) marc("u2", sumar(qAnterior.inicio, 1), "08:05", null, null);
  if (location.search.includes("yamarque")) marc("u1", hoy, "08:03", null, null);
  // ?incompleto: Andrés trabajó 1 hora de un turno Mañana en la quincena anterior (menos de la mitad)
  if (location.search.includes("incompleto")) marc("u2", sumar(qAnterior.inicio, 3), "08:00", "09:00", 11, { incompleta: true });
  if (location.search.includes("diadepago")) marc("u1", sumar(qAnterior.inicio, 2), "08:00", "14:15", 11);
  // ?salioantes (v27): Jessica sale 1 hora y media antes de un Tarde (14:15–21:00, $38.000) y llega 15 min tarde a otro
  if (location.search.includes("salioantes")) {
    marc("u1", sumar(qActual.inicio, 1), "14:15", "19:30", 12, { minutos_temprano: 90 });
    marc("u1", sumar(qActual.inicio, 2), "14:30", "21:00", 12, { minutos_tarde: 15 });
  }
  // Un pago viejo (para el historial): Andrés, quincena anterior
  if (!location.search.includes("diadepago") && !location.search.includes("sinsalida") && !location.search.includes("incompleto")) {
    T.nomina_pagos.push({ id: 1, negocio_id: 1, usuario_id: "u2", periodo_inicio: qAnterior.inicio, periodo_fin: qAnterior.fin, total: 38000, total_ajustes: 0,
      descuento_sugerido: 0, descuento_aplicado: 0, medio: "nequi", pagado_en: qAnterior.dia_pago + "T20:00:00Z", pagado_por: "Jessica (a@b.co)",
      detalle: { turnos: [{ sede: "Sede principal", turno: "Mañana", cantidad: 1, valor: 38000, subtotal: 38000 }], ajustes: [], total: 38000 } });
  }
  // ?variosgrupos: además de Spa, hay a quién buscar por Desparasitación y Antipulgas
  if (location.search.includes("variosgrupos")) T.pendientes.push(
    { mascota_id: 3, cliente_id: 2, mascota: "Rocky", especie: "perro", cliente: "Carlos", telefono: "3105556677", grupo: "Desparasitación", ultima_fecha: dia(-100), dias_de_retraso: 10, ultima_sede_id: 1 },
    { mascota_id: 1, cliente_id: 1, mascota: "Luna", especie: "perro", cliente: "Ana", telefono: "3001234567", grupo: "Antipulgas", ultima_fecha: dia(-130), dias_de_retraso: 40, ultima_sede_id: 1 });
  const esEmpleado = location.search.includes("empleado");
  // Lo que la base (RLS) no le deja cambiar al colaborador: la actualización no devuelve filas.
  const SOLO_ADMIN_LEER = ["turnos", "turnos_valores", "nomina_config", "marcaciones", "marcaciones_cambios"];
  const SOLO_ADMIN = { pagos: ["insert", "update", "delete"], razas: ["insert", "update", "delete"], grupos_recordatorio: ["insert", "update", "delete"], tipos_servicio: ["insert", "update", "delete"], videos: ["delete"] };
  // Los videos de prueba sin negocio son de Pet Garden (negocio 1).
  T.videos.forEach((v) => { if (v.negocio_id === undefined) v.negocio_id = 1; });
  // Planes con módulos apagados (para probar los límites del plan)
  if (location.search.includes("sinrecordatorios")) T.planes.forEach((p) => { p.recordatorios = false; });
  if (location.search.includes("sinreportes")) T.planes.forEach((p) => { p.reportes = false; });
  if (location.search.includes("sinnominaplan")) T.planes.forEach((p) => { p.nomina = false; });
  // Todo lo que ya existe es de la sede principal; los precios de las razas quedan en la sede 1 (y en la 2 si existe)
  ["agenda", "citas", "servicios", "historial"].forEach((t) => T[t].forEach((r) => { if (r.sede_id === undefined) { r.sede_id = 1; r.sede = "Sede principal"; } }));
  T.pendientes.forEach((p) => { p.ultima_sede_id = 1; });
  // ---------- Bebé (v22) ---------- ?sinv22 (la base aún no tiene el precio bebé), ?lunabebe (Luna nació hace 3 meses)
  const sinV22 = location.search.includes("sinv22");
  if (!sinV22) {
    T.razas[0].precio_bano_bebe = 22000; // Criollo; Persa queda sin precio bebé
    T.negocios.forEach((ng) => { ng.meses_bebe = 6; });
    T.mascotas_resumen.forEach((m) => { m.fecha_nacimiento = null; });
    if (location.search.includes("lunabebe")) T.mascotas_resumen.find((m) => m.mascota === "Luna").fecha_nacimiento = dia(-92);
    // ?cumples: Luna cumple 3 años hoy, Simba 1 año en 3 días y Rocky 2 años en 10 días (no es de esta semana)
    const haceAnios = (n, enDias) => { const d = dia(enDias); return String(Number(d.slice(0, 4)) - n) + d.slice(4); };
    if (location.search.includes("cumples")) [["Luna", 3, 0], ["Simba", 1, 3], ["Rocky", 2, 10]].forEach(([nom, n, dd]) => {
      T.mascotas_resumen.find((m) => m.mascota === nom).fecha_nacimiento = haceAnios(n, dd); });
  }
  // ---------- Cumpleaños (v25) ---------- ?sinv25: la base aún no los tiene
  const sinV25 = location.search.includes("sinv25");
  if (!sinV25) { T.cumpleanos_felicitados = []; T.negocios.forEach((ng) => { ng.mensaje_cumpleanos = null; }); }
  T.mascotas = T.mascotas_resumen.map((m) => ({ id: m.mascota_id, nombre: m.mascota, especie: m.especie, raza_id: m.raza_id, cliente_id: m.cliente_id,
    descripcion_corte: m.descripcion_corte ?? null, negocio_id: 1, ...(sinV22 ? {} : { fecha_nacimiento: m.fecha_nacimiento }) }));
  T.sedes.filter((x) => x.negocio_id === 1).forEach((sd) => T.razas.forEach((r) => T.precios_sede.push({
    negocio_id: 1, sede_id: sd.id, raza_id: r.id, precio_bano: r.precio_bano, precio_corte: r.precio_corte,
    precio_corte_bano: r.precio_corte_bano, precio_unas: r.precio_unas ?? null, recargo_medicado: r.recargo_medicado,
    ...(sinV22 ? {} : { precio_bano_bebe: r.precio_bano_bebe ?? null }) })));
  T.razas.forEach((r) => { r.negocio_id = 1; });
  window.__T = T;
  window.__log = [];

  class B {
    constructor(t) { this.t = t; this.f = []; this.op = "select"; this.o = []; this.lim = null; this.rg = null; this.one = false; this.ret = false; }
    select(_c, opts) { this.cols = _c || ""; if (this.op !== "select") this.ret = true; this.cnt = opts && opts.count; this.head = opts && opts.head; return this; }
    eq(c, v) { this.f.push((r) => r[c] === v); return this; }
    neq(c, v) { this.f.push((r) => r[c] !== v); return this; }
    gte(c, v) { this.f.push((r) => r[c] != null && r[c] >= v); return this; }
    lte(c, v) { this.f.push((r) => r[c] != null && r[c] <= v); return this; }
    lt(c, v) { this.f.push((r) => r[c] != null && r[c] < v); return this; }
    in(c, vs) { this.f.push((r) => vs.includes(r[c])); return this; }
    // Como PostgREST: "col.ilike.*texto*,col2.ilike.*texto*" = alguna de las columnas contiene el texto
    or(expr) {
      const partes = String(expr).split(",").map((x) => x.match(/^(\w+)\.ilike\.\*(.*)\*$/)).filter(Boolean);
      if (partes.length) this.f.push((r) => partes.some(([, c, t]) => String(r[c] ?? "").toLowerCase().includes(t.toLowerCase())));
      return this;
    }
    ilike(c, patron) { const t = String(patron).replace(/^\*|\*$/g, "").replace(/^%|%$/g, "").toLowerCase(); this.f.push((r) => String(r[c] ?? "").toLowerCase().includes(t)); return this; }
    order(c, o) { this.o.push([c, !o || o.ascending !== false]); return this; }
    limit(n) { this.lim = n; return this; }
    range(a, b) { this.rg = [a, b]; return this; }
    single() { this.one = true; return this; }
    maybeSingle() { this.one = true; this.maybe = true; return this; }
    insert(d) { this.op = "insert"; this.d = d; return this; }
    upsert(d, o) { this.op = "upsert"; this.d = d; this.conflicto = ((o && o.onConflict) || "id").split(","); return this; }
    update(d) { this.op = "update"; this.d = d; return this; }
    delete() { this.op = "delete"; return this; }
    then(ok, ko) { return Promise.resolve(this.run()).then(ok, ko); }
    run() {
      window.__log.push([this.op, this.t, this.d]);
      if (this.t === "razas_sede") {
        T.razas_sede = [];
        T.sedes.forEach((sd) => T.razas.filter((r) => r.negocio_id === sd.negocio_id).forEach((r) => {
          const p = T.precios_sede.find((x) => x.sede_id === sd.id && x.raza_id === r.id) || {};
          T.razas_sede.push({ sede_id: sd.id, id: r.id, nombre: r.nombre, especie: r.especie, negocio_id: r.negocio_id,
            precio_bano: p.precio_bano ?? null, precio_corte: p.precio_corte ?? null, precio_corte_bano: p.precio_corte_bano ?? null,
            precio_unas: p.precio_unas ?? null, recargo_medicado: p.recargo_medicado ?? null, ...(sinV22 ? {} : { precio_bano_bebe: p.precio_bano_bebe ?? null }) });
        }));
      }
      if (!T[this.t]) return { data: null, error: { message: `relation "public.${this.t}" does not exist` } };
      // ?sinv21: la base aún no tiene la columna "motivo" en pendientes_descartados
      if (this.t === "pendientes_descartados" && location.search.includes("sinv21")
          && ((this.op === "insert" && (Array.isArray(this.d) ? this.d[0] : this.d).motivo !== undefined) || (this.op === "select" && String(this.cols).includes("motivo")))) {
        return { data: null, error: { message: "column pendientes_descartados.motivo does not exist" } };
      }
      if (this.t === "negocios" && sinV25 && (String(this.cols).includes("mensaje_cumpleanos") || (this.d && "mensaje_cumpleanos" in this.d))) {
        return { data: null, error: { message: "column negocios.mensaje_cumpleanos does not exist" } };
      }
      if (this.t === "cumpleanos_felicitados" && this.op === "insert") {
        const x = [].concat(this.d)[0];
        if (T.cumpleanos_felicitados.some((r) => r.mascota_id === x.mascota_id && r.cumple === x.cumple)) return { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "cumpleanos_felicitados_mascota_id_cumple_key"' } };
        x.creado_en = new Date().toISOString(); x.creado_por = "Jessica (a@b.co)";
      }
      if (this.t === "pendientes_descartados" && this.op === "insert") [].concat(this.d).forEach((x) => { x.creado_en = x.creado_en || new Date().toISOString(); x.creado_por = x.creado_por || "Jessica (a@b.co)"; });
      const tabla = T[this.t];
      const mi = miNegocio();
      // Como la base: con sesión solo se ven las filas del propio negocio (DALU ve todos los perfiles y negocios).
      const deMiNegocio = (r) => !sesion || r.negocio_id === undefined || r.negocio_id === mi ||
        (esDalu && ["perfiles", "invitaciones", "pagos"].includes(this.t));
      const pausado = sesion && !esDalu && !(T.negocios.find((n) => n.id === mi) || {}).activo;
      if (this.t === "pagos" && sesion && !esDalu) return { data: this.op === "select" ? [] : null,
        error: this.op === "select" ? null : { message: 'new row violates row-level security policy for table "pagos"' } };
      const pasa = (r) => !(esEmpleado && SOLO_ADMIN_LEER.includes(this.t)) && (this.t === "negocios" || this.t === "planes" || (deMiNegocio(r) && !(pausado && r.negocio_id !== undefined && this.t !== "perfiles")))
        && this.f.every((fn) => fn(r));
      // Empresa en pausa: la base no deja escribir (solo lectura)
      if (["insert", "update", "delete", "upsert"].includes(this.op) && sesion && !esDalu
          && (T.negocios.find((n) => n.id === mi) || {}).estado === "pausa") {
        return { data: null, error: { message: "Tu empresa está en pausa: puedes consultar tu información, pero no hacer cambios. Comunícate con DALU para reactivarla." } };
      }
      if (esEmpleado && (SOLO_ADMIN[this.t] || []).includes(this.op)) {
        if (this.op === "insert") return { data: null, error: { message: 'new row violates row-level security policy for table "' + this.t + '"' } };
        return { data: [], error: null };
      }
      if (this.op === "upsert") {
        const filas = (Array.isArray(this.d) ? this.d : [this.d]).map((x) => {
          const existe = tabla.find((r) => this.conflicto.every((k) => r[k] === x[k]));
          if (existe) return Object.assign(existe, x);
          const nueva = { negocio_id: mi, ...x };
          tabla.push(nueva);
          return nueva;
        });
        return { data: this.ret ? filas : null, error: null };
      }
      if (this.t === "sedes" && this.op === "insert") {
        const plan = T.planes.find((p) => p.id === (T.negocios.find((n) => n.id === mi) || {}).plan_id);
        if (T.sedes.filter((x) => x.negocio_id === mi && x.activo).length >= plan.max_sedes) {
          return { data: null, error: { message: `Tu plan permite ${plan.max_sedes} sede(s). Para agregar más, cambia de plan con DALU.` } };
        }
      }
      if (this.op === "insert") {
        const base = this.t === "sedes" ? { activo: true, creado_en: new Date().toISOString() } : {};
        const filas = (Array.isArray(this.d) ? this.d : [this.d]).map((x) => ({ id: Math.floor(Math.random() * 1e6), negocio_id: mi, ...base, ...x }));
        tabla.push(...filas); return { data: this.ret ? filas : null, error: null };
      }
      if (this.op === "update" && this.t === "mascotas" && sinV22 && "fecha_nacimiento" in this.d) return { data: null, error: { message: "column mascotas.fecha_nacimiento does not exist" } };
      if (this.op === "update" && this.t === "mascotas") tabla.filter(pasa).forEach((r) => { // la vista mascotas_resumen refleja el cambio
        const v = T.mascotas_resumen.find((x) => x.mascota_id === r.id); if (!v) return;
        if ("fecha_nacimiento" in this.d) v.fecha_nacimiento = this.d.fecha_nacimiento;
        if ("nombre" in this.d) v.mascota = this.d.nombre; if ("raza_id" in this.d) v.raza_id = this.d.raza_id; });
      if (this.op === "update") { const fs = tabla.filter(pasa); fs.forEach((r) => Object.assign(r, this.d)); return { data: this.ret ? fs : null, error: null }; }
      if (this.op === "delete") {
        const fs = tabla.filter(pasa); T[this.t] = tabla.filter((r) => !pasa(r));
        if (this.t === "servicios") { const ids = fs.map((x) => x.id); T.historial = T.historial.filter((h) => !ids.includes(h.id)); }
        if (this.t === "citas") { const ids = fs.map((x) => x.id); T.agenda = T.agenda.filter((h) => !ids.includes(h.id)); }
        return { data: this.ret ? fs : null, error: null };
      }
      let fs = tabla.filter(pasa);
      for (const [c, asc] of [...this.o].reverse()) fs = fs.slice().sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1));
      const total = fs.length;
      if (this.cnt && this.head) return { count: total, data: null, error: null };
      if (this.rg) fs = fs.slice(this.rg[0], this.rg[1] + 1);
      if (this.lim) fs = fs.slice(0, this.lim);
      (window.__lecturas = window.__lecturas || []).push({ t: this.t, filas: fs.length, total });
      if (this.t === "perfiles") fs = fs.map((p) => {
        const n = T.negocios.find((x) => x.id === p.negocio_id && (x.activo || esDalu));
        return { ...p, negocios: n ? { ...n, planes: T.planes.find((pl) => pl.id === n.plan_id) || null } : null };
      });
      if (this.one) return { data: fs[0] || null, error: fs[0] || this.maybe ? null : { message: "no rows" } };
      return { data: JSON.parse(JSON.stringify(fs)), error: null, ...(this.cnt ? { count: total } : {}) };
    }
  }

  // Lógica de nómina de mentira (la real está en sql-v20-nomina.sql y se prueba aparte en la base)
  function rpcNomina(n, d) {
    if (sinNomina) return { error: `Could not find the function public.${n} in the schema cache` };
    const yo = sesion && sesion.user.id;
    const persona = (id) => { const p = T.perfiles.find((x) => x.id === id); return p ? (p.nombre || p.correo) : "?"; };
    const horaBog = (f) => new Date(f).toLocaleTimeString("en-GB", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit" });
    const hoyMarc = () => T.marcaciones.find((m) => m.usuario_id === yo && m.fecha === hoy);
    if (n === "mi_marcacion_hoy") { const m = hoyMarc(); return { data: { llegada: m ? m.llegada : null, salida: m ? m.salida : null } }; }
    if (n === "marcar_llegada") {
      if (hoyMarc()) return { error: "Ya marcaste tu llegada hoy." };
      const ahora = new Date().toISOString();
      T.marcaciones.push({ id: T.marcaciones.length + 1, negocio_id: 1, sede_id: d.p_sede_id || 1, usuario_id: yo, fecha: hoy, llegada: ahora, salida: null, turno_id: null,
        minutos_tarde: 0, minutos_temprano: 0, ubicacion_llegada: d.p_ubicacion || null, ubicacion_salida: null, corregida: false });
      return { data: { llegada: ahora, salida: null } };
    }
    if (n === "marcar_salida") {
      const m = hoyMarc(); if (!m) return { error: "Primero marca tu llegada." }; if (m.salida) return { error: "Ya marcaste tu salida hoy." };
      m.salida = new Date(Date.now() + 1000).toISOString(); m.turno_id = 12; m.ubicacion_salida = d.p_ubicacion || null;
      return { data: { llegada: m.llegada, salida: m.salida } };
    }
    if (esEmpleado) return { error: "Esta acción es solo para el administrador." };
    const valor = (turnoId, fecha) => { const v = T.turnos_valores.filter((x) => x.turno_id === turnoId && x.desde <= fecha).sort((a, b) => (a.desde < b.desde ? 1 : -1))[0]; return v ? Number(v.valor) : 0; };
    // Igual que duracion_texto de la base (v26)
    const duracion = (min) => { if (min < 60) return `${min} minutos`; const c = Math.round(min / 15), h = Math.floor(c / 4);
      return `${h} ${h === 1 ? "hora" : "horas"}${["", " y 15", " y media", " y 45"][c % 4]}`; };
    const desc = (min) => (min <= 10 ? 0 : Math.floor(min / 10) * 500);
    const pagada = (u, f) => T.nomina_pagos.some((p) => p.usuario_id === u && p.periodo_inicio === quincena(f).inicio);
    const liquidar = (u, inicio) => {
      const qz = quincena(inicio);
      const ms = T.marcaciones.filter((m) => m.usuario_id === u && m.fecha >= qz.inicio && m.fecha <= qz.fin);
      const grupos = {};
      ms.filter((m) => m.salida && m.turno_id && !m.incompleta).forEach((m) => {
        const t = T.turnos.find((x) => x.id === m.turno_id); const sd = T.sedes.find((x) => x.id === m.sede_id);
        const k = `${sd.nombre}|${t.nombre}|${valor(t.id, m.fecha)}`;
        grupos[k] = grupos[k] || { sede: sd.nombre, turno: t.nombre, cantidad: 0, valor: valor(t.id, m.fecha), subtotal: 0 };
        grupos[k].cantidad++; grupos[k].subtotal += valor(t.id, m.fecha);
      });
      const turnos = Object.values(grupos);
      const ajustes = T.nomina_ajustes.filter((a) => a.usuario_id === u && a.fecha >= qz.inicio && a.fecha <= qz.fin);
      // v27: llegar tarde = gracia + bloques; salir antes = parte proporcional del turno (redondeada a $100), sin gracia
      const minDia = (h) => { const [a, b] = String(h).split(":").map(Number); return a * 60 + b; };
      const descSalida = (m) => {
        const t = T.turnos.find((x) => x.id === m.turno_id);
        if (!m.minutos_temprano || !t) return 0;
        const v = valor(t.id, m.fecha) || 0;
        return Math.min(v, Math.round((v * m.minutos_temprano) / (minDia(t.hora_fin) - minDia(t.hora_inicio)) / 100) * 100);
      };
      const descuentos = ms.filter((m) => m.salida && !m.incompleta).map((m) => {
        const vt = desc(m.minutos_tarde), vs = descSalida(m);
        return { fecha: m.fecha, tarde: m.minutos_tarde, temprano: m.minutos_temprano, valor_tarde: vt, valor_temprano: vs, valor: vt + vs };
      }).filter((x) => x.valor > 0);
      const tt = turnos.reduce((s, x) => s + x.subtotal, 0), ta = ajustes.reduce((s, x) => s + x.valor, 0);
      // Día por día (v26)
      const dias = ms.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).map((m) => {
        const t = T.turnos.find((x) => x.id === m.turno_id) || {}; const sd = T.sedes.find((x) => x.id === m.sede_id) || {};
        const est = !m.salida ? "sin_salida" : m.incompleta ? "incompleto" : "ok";
        return { fecha: m.fecha, sede: sd.nombre, turno: t.nombre || null, valor: est === "ok" && t.id ? valor(t.id, m.fecha) : null, estado: est, tarde: m.minutos_tarde, temprano: m.minutos_temprano, clase: t.clase || null, llegada: m.llegada, salida: m.salida };
      });
      return { dias, periodo_inicio: qz.inicio, periodo_fin: qz.fin, dia_pago: qz.dia_pago, turnos, total_turnos: tt, ajustes, total_ajustes: ta, descuentos,
        descuento_sugerido: descuentos.reduce((s, x) => s + x.valor, 0), sin_salida: ms.filter((m) => !m.salida).length,
        incompletos: ms.filter((m) => m.incompleta).length, total_sin_descuento: tt + ta };
    };
    const liquidacionQuincena = (fecha) => {
      const qz = quincena(fecha);
      const gente = [...new Set([...T.marcaciones.filter((m) => m.fecha >= qz.inicio && m.fecha <= qz.fin).map((m) => m.usuario_id),
        ...T.nomina_ajustes.filter((a) => a.fecha >= qz.inicio && a.fecha <= qz.fin).map((a) => a.usuario_id),
        ...T.nomina_pagos.filter((p) => p.periodo_inicio === qz.inicio).map((p) => p.usuario_id)])];
      return gente.map((u) => { const p = T.nomina_pagos.find((x) => x.usuario_id === u && x.periodo_inicio === qz.inicio);
        return { usuario_id: u, persona: persona(u), rol: (T.perfiles.find((x) => x.id === u) || {}).rol, pagada: !!p, liquidacion: p ? p.detalle : liquidar(u, qz.inicio),
          pago: p ? { id: p.id, total: p.total, medio: p.medio, pagado_en: p.pagado_en, pagado_por: p.pagado_por, descuento_aplicado: p.descuento_aplicado } : null };
      }).sort((a, b) => (a.persona < b.persona ? -1 : 1));
    };
    if (n === "personas_nomina") return { data: T.perfiles.filter((p) => p.negocio_id === 1).map((p) => ({ id: p.id, persona: p.nombre || p.correo, rol: p.rol })) };
    if (n === "nomina_alertas") return { data: [
      ...T.marcaciones.filter((m) => !m.salida && m.fecha < hoy).map((m) => ({ tipo: "sin_salida", marcacion_id: m.id, fecha: m.fecha, persona: persona(m.usuario_id), detalle: "Marcó llegada a las 8:05 a. m. y no marcó salida." })),
      ...T.marcaciones.filter((m) => m.incompleta).map((m) => ({ tipo: "incompleto", marcacion_id: m.id, fecha: m.fecha, persona: persona(m.usuario_id), detalle: "Trabajó 8:00 a. m. a 9:00 a. m., menos de la mitad del turno Mañana. Revísalo (corrígelo o confírmalo) para poder pagarlo." })),
      ...T.marcaciones.filter((m) => m.minutos_tarde > 60).map((m) => ({ tipo: "muy_tarde", marcacion_id: m.id, fecha: m.fecha, persona: persona(m.usuario_id), detalle: `Llegó ${duracion(m.minutos_tarde)} tarde.` }))] };
    if (n === "liquidacion_quincena") return { data: liquidacionQuincena(d.p_fecha) };
    if (n === "nomina_por_pagar") {
      const salida = [];
      [qActual, qAnterior].forEach((qz) => { if (sumar(qz.dia_pago, -1) <= hoy) liquidacionQuincena(qz.inicio).filter((l) => !l.pagada && l.liquidacion.total_sin_descuento)
        .forEach((l) => salida.push({ periodo_inicio: qz.inicio, periodo_fin: qz.fin, dia_pago: qz.dia_pago, usuario_id: l.usuario_id, persona: l.persona, total: l.liquidacion.total_sin_descuento })); });
      return { data: salida };
    }
    if (n === "pagar_quincena") {
      if (pagada(d.p_usuario, d.p_fecha)) return { error: "Esa quincena ya está pagada." };
      const l = liquidar(d.p_usuario, d.p_fecha);
      if (l.sin_salida) return { error: "Hay días sin salida en esta quincena. Complétalos antes de pagar." };
      if (l.incompletos) return { error: "Hay turnos incompletos sin revisar en esta quincena. Revísalos antes de pagar." };
      const descuento = d.p_aplicar_descuento ? l.descuento_sugerido : 0;
      const pago = { id: T.nomina_pagos.length + 10, negocio_id: 1, usuario_id: d.p_usuario, periodo_inicio: l.periodo_inicio, periodo_fin: l.periodo_fin,
        total: l.total_sin_descuento - descuento, total_ajustes: l.total_ajustes, descuento_sugerido: l.descuento_sugerido, descuento_aplicado: descuento, medio: d.p_medio,
        pagado_en: new Date().toISOString(), pagado_por: "Jessica (a@b.co)", detalle: { ...l, descuento_aplicado: descuento, total: l.total_sin_descuento - descuento } };
      T.nomina_pagos.push(pago);
      return { data: { id: pago.id, total: pago.total } };
    }
    if (n === "agregar_ajuste") {
      if (!d.p_nota || d.p_nota.trim().length < 3) return { error: "La nota es obligatoria." };
      if (pagada(d.p_usuario, d.p_fecha)) return { error: "Esa quincena ya está pagada: agrega el ajuste en la siguiente." };
      const id = T.nomina_ajustes.length + 1;
      T.nomina_ajustes.push({ id, usuario_id: d.p_usuario, fecha: d.p_fecha, valor: d.p_valor, nota: d.p_nota, automatico: false });
      return { data: id };
    }
    if (n === "quitar_ajuste") { T.nomina_ajustes = T.nomina_ajustes.filter((a) => a.id !== d.p_id); return { data: null }; }
    if (n === "marcaciones_periodo") return { data: T.marcaciones.filter((m) => m.fecha >= d.p_desde && m.fecha <= d.p_hasta && (!d.p_usuario || m.usuario_id === d.p_usuario) && (!d.p_sede || m.sede_id === d.p_sede))
      .sort((a, b) => (a.fecha + a.llegada < b.fecha + b.llegada ? -1 : 1))
      .map((m) => { const t = T.turnos.find((x) => x.id === m.turno_id) || {}; const sd = T.sedes.find((x) => x.id === m.sede_id) || {};
        return { ...m, sede: sd.nombre, persona: persona(m.usuario_id), turno: t.nombre || null, clase: t.clase || null, pagada: pagada(m.usuario_id, m.fecha) }; }) };
    if (n === "corregir_marcacion") {
      if (!d.p_motivo || d.p_motivo.trim().length < 3) return { error: "Escribe el motivo de la corrección." };
      const m = T.marcaciones.find((x) => x.id === d.p_id); if (!m) return { error: "No encontré esa marcación." };
      if (d.p_salida && d.p_salida <= d.p_llegada) return { error: "La salida debe ser después de la llegada." };
      const antes = { llegada: m.llegada, salida: m.salida, turno: (T.turnos.find((x) => x.id === m.turno_id) || {}).nombre || null };
      m.llegada = d.p_llegada; m.salida = d.p_salida; m.corregida = true; m.incompleta = false;
      const h = horaBog(d.p_llegada), hs = d.p_salida ? horaBog(d.p_salida) : null;
      m.turno_id = !hs ? null : d.p_turno_id || (h < "11:30" && hs >= "17:30" ? 13 : hs < "17:30" ? 11 : 12);
      const despues = { llegada: m.llegada, salida: m.salida, turno: (T.turnos.find((x) => x.id === m.turno_id) || {}).nombre || null };
      T.marcaciones_cambios.push({ id: T.marcaciones_cambios.length + 1, marcacion_id: m.id, cambiado_por: "Jessica (a@b.co)", cambiado_en: new Date().toISOString(), motivo: d.p_motivo, antes, despues });
      return { data: null };
    }
    if (n === "agregar_marcacion") {
      const fecha = new Date(d.p_llegada).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
      if (T.marcaciones.some((m) => m.usuario_id === d.p_usuario && m.fecha === fecha)) return { error: "Esa persona ya tiene marcación ese día: corrígela en vez de agregar otra." };
      const h = horaBog(d.p_llegada), hs = horaBog(d.p_salida);
      T.marcaciones.push({ id: T.marcaciones.length + 1, negocio_id: 1, sede_id: d.p_sede_id, usuario_id: d.p_usuario, fecha, llegada: d.p_llegada, salida: d.p_salida,
        turno_id: d.p_turno_id || (h < "11:30" && hs >= "17:30" ? 13 : hs < "17:30" ? 11 : 12), minutos_tarde: 0, minutos_temprano: 0, corregida: true });
      return { data: T.marcaciones.length };
    }
    if (n === "historial_pagos") return { data: T.nomina_pagos.filter((p) => (!d.p_mes || p.periodo_inicio.slice(0, 7) === d.p_mes.slice(0, 7)) && (!d.p_usuario || p.usuario_id === d.p_usuario))
      .map((p) => ({ ...p, persona: persona(p.usuario_id) })) };
    return { error: "rpc sin simular: " + n };
  }
  let sesion = { user: { id: "u1", email: "a@b.co", user_metadata: { nombre: "Jessica" } } };
  const esDalu = location.search.includes("dalu");
  function miNegocio() { const p = T.perfiles.find((x) => sesion && x.id === sesion.user.id); return p ? p.negocio_id : null; }
  if (location.search.includes("sinsesion")) sesion = null;
  let oyente = null;
  window.supabase = {
    createClient: () => ({
      from: (t) => new B(t),
      rpc: (n, d) => {
        window.__log.push(["rpc", n, d]);
        const ahora = new Date().toISOString();

        // ---------- Nómina ----------
        const NOMINA = ["mi_marcacion_hoy", "marcar_llegada", "marcar_salida", "personas_nomina", "nomina_alertas", "nomina_por_pagar", "liquidacion_quincena",
          "pagar_quincena", "agregar_ajuste", "quitar_ajuste", "marcaciones_periodo", "corregir_marcacion", "agregar_marcacion", "historial_pagos"];
        if (NOMINA.includes(n)) {
          const r = rpcNomina(n, d || {});
          return Promise.resolve(r.error ? { data: null, error: { message: r.error, code: /Could not find/.test(r.error) ? "PGRST202" : "P0001" } } : { data: r.data, error: null });
        }
        const anular = (sid, motivo) => {
          const sv = T.servicios.find((x) => x.id === sid); if (!sv) return "El servicio no existe o ya fue anulado.";
          const h = T.historial.find((x) => x.id === sid) || {};
          T.servicios_anulados.push({ id: Math.random(), servicio_id: sid, cita_id: sv.cita_id, mascota_id: h.mascota_id, fecha: sv.fecha, servicio: h.servicio, precio_cobrado: sv.precio_cobrado, motivo, anulado_por: "Jessica", anulado_en: ahora });
          T.servicios = T.servicios.filter((x) => x.id !== sid); T.historial = T.historial.filter((x) => x.id !== sid);
          if (sv.cita_id) cancelar(sv.cita_id, motivo);
        };
        const cancelar = (cid, motivo) => {
          const a = T.agenda.find((x) => x.id === cid); if (a) a.estado = "cancelada";
          const c = T.citas.find((x) => x.id === cid); if (c) Object.assign(c, { estado: "cancelada", cancelada_por: "Jessica", cancelada_en: ahora, motivo_cancelacion: motivo });
        };
        if (n === "anular_servicio") { const e = anular(d.p_servicio_id, d.p_motivo); return Promise.resolve({ data: null, error: e ? { message: e } : null }); }
        if (n === "cancelar_cita") {
          const sv = T.servicios.find((x) => x.cita_id === d.p_cita_id);
          const ya = T.citas.find((x) => x.id === d.p_cita_id);
          if (!sv && ya && ya.estado === "cancelada") return Promise.resolve({ data: null, error: { message: "La cita no existe o ya estaba cancelada." } });
          if (sv) anular(sv.id, d.p_motivo); else cancelar(d.p_cita_id, d.p_motivo);
          return Promise.resolve({ data: null, error: null });
        }
        if (n === "cumpleanos_proximos") {
          if (sinV25) return Promise.resolve({ data: null, error: { code: "PGRST202", message: "Could not find the function public.cumpleanos_proximos" } });
          const bis = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
          const enAnio = (nac, a) => { const [, m, d] = nac.split("-").map(Number); return `${a}-${String(m).padStart(2, "0")}-${String(m === 2 && d === 29 && !bis(a) ? 28 : d).padStart(2, "0")}`; };
          const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
          const lista = T.mascotas_resumen.filter((m) => m.fecha_nacimiento && m.activo !== false).map((m) => {
            let c = enAnio(m.fecha_nacimiento, Number(hoy.slice(0, 4))); if (c < hoy) c = enAnio(m.fecha_nacimiento, Number(hoy.slice(0, 4)) + 1);
            const f = T.cumpleanos_felicitados.find((x) => x.mascota_id === m.mascota_id && x.cumple === c);
            return { mascota_id: m.mascota_id, mascota: m.mascota, especie: m.especie, cliente_id: m.cliente_id, cliente: m.cliente, telefono: m.telefono,
              fecha_nacimiento: m.fecha_nacimiento, cumple: c, anios: Number(c.slice(0, 4)) - Number(m.fecha_nacimiento.slice(0, 4)), dias_faltan: dias(hoy, c),
              ultima_sede_id: 1, felicitado_id: f ? f.id : null, felicitado_en: f ? f.creado_en : null, felicitado_por: f ? f.creado_por : null };
          }).filter((x) => x.anios >= 1 && x.dias_faltan < ((d && d.p_dias) || 7)).sort((a, b) => (a.cumple < b.cumple ? -1 : a.cumple > b.cumple ? 1 : 0));
          return Promise.resolve({ data: lista, error: null });
        }
        if (n === "es_dalu") return Promise.resolve({ data: esDalu, error: null });
        if (n === "mi_empresa_estado") {
          const ng = T.negocios.find((x) => x.id === miNegocio());
          return Promise.resolve({ data: ng ? [{ nombre: ng.nombre, estado: ng.estado }] : [], error: null });
        }
        if (n === "mis_sedes") {
          const perfil = T.perfiles.find((x) => x.id === sesion.user.id) || {};
          const ids = perfil.rol === "administrador"
            ? T.sedes.filter((x) => x.negocio_id === miNegocio()).map((x) => x.id)
            : T.usuarios_sedes.filter((x) => x.usuario_id === sesion.user.id).map((x) => x.sede_id);
          return Promise.resolve({ data: ids, error: null });
        }
        if (n === "mi_suscripcion") {
          const perfil = T.perfiles.find((x) => x.id === sesion.user.id);
          if (!perfil || perfil.rol !== "administrador") return Promise.resolve({ data: [], error: null });
          const ng = T.negocios.find((x) => x.id === miNegocio());
          const plan = T.planes.find((x) => x.id === ng.plan_id);
          const ultimo = T.pagos.filter((x) => x.negocio_id === ng.id).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
          return Promise.resolve({ data: [{ plan: plan.nombre, precio_mensual: plan.precio_mensual,
            ultimo_pago: ultimo ? ultimo.fecha : null, proximo_pago: ultimo ? ultimo.proximo_pago : null,
            cliente_desde: ng.creado_en.slice(0, 10) }], error: null });
        }
        if (n === "resumen_mes") {
          const cero = location.search.includes("mesvacio");
          return Promise.resolve({ data: [cero ? { citas_agendadas: 0, servicios: 0, mascotas_atendidas: 0, mascotas_nuevas: 0, mascotas_regresaron: 0 }
            : { citas_agendadas: 42, servicios: 38, mascotas_atendidas: 30, mascotas_nuevas: 6, mascotas_regresaron: 24 }], error: null });
        }
        if (n === "uso_negocios") return Promise.resolve({ data: T.negocios.map((ng) => ({
          negocio_id: ng.id,
          sedes: T.sedes.filter((x) => x.negocio_id === ng.id && x.activo).length,
          usuarios: T.perfiles.filter((x) => x.negocio_id === ng.id).length,
          invitaciones: T.invitaciones.filter((x) => x.negocio_id === ng.id).length,
          clientes: ng.id === 1 ? 120 : 15, mascotas: ng.id === 1 ? 150 : 18, citas_mes: ng.id === 1 ? 55 : 4, servicios_mes: ng.id === 1 ? 52 : 3,
          ultima_actividad: dia(-1), ultimo_ingreso: ng.id === 1 ? new Date().toISOString() : "2026-10-20T15:00:00Z" })), error: null });
        if (n === "usuarios_de_negocio") return Promise.resolve({ data: T.perfiles.filter((x) => x.negocio_id === d.p_negocio_id)
          .map((x) => ({ id: x.id, nombre: x.nombre, correo: x.correo, rol: x.rol, creado_en: x.creado_en, ultimo_ingreso: "2026-10-20T15:00:00Z" })), error: null });
        if (n === "invitar_usuario") {
          const correo = String(d.p_correo || "").toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) return Promise.resolve({ data: null, error: { message: "Escribe un correo válido." } });
          if (T.perfiles.some((p) => p.correo === correo && p.negocio_id)) return Promise.resolve({ data: null, error: { message: "Ese correo ya tiene acceso a un negocio y no se puede invitar." } });
          const negocioId = d.p_negocio_id || miNegocio();
          const plan = T.planes.find((pl) => pl.id === (T.negocios.find((x) => x.id === negocioId) || {}).plan_id);
          if (plan && T.perfiles.filter((x) => x.negocio_id === negocioId).length
              + T.invitaciones.filter((x) => x.negocio_id === negocioId && x.correo !== correo).length >= plan.max_usuarios) {
            return Promise.resolve({ data: null, error: { message: `Tu plan permite ${plan.max_usuarios} usuarios. Para agregar más, cambia de plan con DALU.` } });
          }
          T.invitaciones = T.invitaciones.filter((i) => i.correo !== correo);
          T.invitaciones.push({ correo, rol: d.p_rol, negocio_id: negocioId, creado_en: ahora, sedes: d.p_sedes || null });
          return Promise.resolve({ data: "invitado", error: null });
        }
        if (n === "crear_negocio") {
          if (!esDalu) return Promise.resolve({ data: null, error: { message: "Solo DALU puede crear negocios." } });
          if (T.negocios.some((x) => x.slug === d.p_slug)) return Promise.resolve({ data: null, error: { message: 'duplicate key value violates unique constraint "negocios_slug_key"' } });
          const id = T.negocios.length + 1;
          T.negocios.push({ id, nombre: d.p_nombre, slug: d.p_slug, activo: true, creado_en: ahora, plan_id: d.p_plan || "basico" });
          T.invitaciones.push({ correo: d.p_correo_admin, rol: "administrador", negocio_id: id, creado_en: ahora });
          return Promise.resolve({ data: id, error: null });
        }
        if (n === "registrar_visita_anterior") {
          const m = T.mascotas_resumen.find((x) => x.mascota_id === d.p_mascota_id) || {};
          const tipo = T.tipos_servicio.find((x) => x.id === d.p_tipo_id) || {};
          const id = 9000 + T.historial.length;
          T.historial.push({ id, mascota_id: d.p_mascota_id, cliente_id: m.cliente_id, mascota: m.mascota, servicio: tipo.nombre, fecha: d.p_fecha, precio_cobrado: d.p_precio, medicado: d.p_medicado, notas: d.p_notas });
          return Promise.resolve({ data: id, error: null });
        }
        if (n === "registrar_cita") {
          const tel = String(d.p_telefono || "");
          let m = T.mascotas_resumen.find((x) => x.mascota.toLowerCase() === String(d.p_mascota_nombre).toLowerCase() && [x.telefono, x.telefono2].includes(tel));
          const nueva = !m;
          if (!m) {
            m = { mascota_id: 7000 + T.mascotas_resumen.length, mascota: d.p_mascota_nombre, especie: d.p_especie, raza_id: d.p_raza_id, cliente_id: 7000, cliente: d.p_cliente_nombre, telefono: tel, visitas: 0, activo: true, fecha_nacimiento: null };
            T.mascotas_resumen.push(m);
            T.mascotas.push({ id: m.mascota_id, nombre: m.mascota, especie: m.especie, raza_id: m.raza_id, negocio_id: 1, fecha_nacimiento: null });
          }
          return Promise.resolve({ data: [{ o_cita_id: 8000, o_mascota_id: m.mascota_id, o_cliente_nuevo: nueva, o_mascota_nueva: nueva }], error: null });
        }
        return Promise.resolve({ data: [{ o_cliente_nuevo: true, o_mascota_nueva: true }], error: null });
      },
      auth: {
        getSession: async () => ({ data: { session: sesion } }),
        onAuthStateChange: (fn) => { oyente = fn; return { data: { subscription: {} } }; },
        signInWithPassword: async () => ({ error: { message: "Invalid login credentials" } }),
        signOut: async () => { sesion = null; oyente && oyente("SIGNED_OUT", null); return {}; },
        updateUser: async (d) => {
          window.__log.push(["updateUser", d]);
          if (location.search.includes("sesionperdida")) return { data: { user: null }, error: { message: "Auth session missing!" } };
          if (d.password && location.search.includes("clavereauth")) return { data: { user: null }, error: { code: "reauthentication_needed", message: "Password update requires reauthentication" } };
          if (d.password && location.search.includes("claveigual")) return { data: { user: null }, error: { code: "same_password", message: "New password should be different from the old password." } };
          return { data: { user: sesion && sesion.user }, error: null };
        },
        resetPasswordForEmail: async (e, o) => {
          window.__log.push(["reset", e, o]);
          if (location.search.includes("correofalla")) return { error: { message: "Error sending recovery email" } };
          return { error: null };
        },
        signUp: async (d) => {
          window.__log.push(["signUp", d.email, d.options]);
          if (!T.invitaciones.some((i) => i.correo === d.email.toLowerCase())) return { data: {}, error: { message: "Database error saving new user" } };
          return { data: { session: null, user: { email: d.email } }, error: null };
        },
      },
      storage: { from: (b) => ({
        list: async (carpeta) => { window.__log.push(["list", b, carpeta]); return { data: [], error: null }; },
        getPublicUrl: (n) => ({ data: { publicUrl: "https://x/" + n } }),
        upload: async (n) => { window.__log.push(["upload", b, n]); return {}; },
        remove: async (ns) => { window.__log.push(["remove", b, ns]); return {}; } }) },
    }),
  };
})();
