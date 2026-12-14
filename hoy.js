"use strict";

/* =====================================================================
   HOY: citas del día y a quién buscar
   (nombreNegocio() se define en app.js)
   ===================================================================== */

// "Descartar" quita a la mascota de "A quién buscar" solo para ESTE ciclo:
// cuando tenga un servicio nuevo, la próxima vez que le toque vuelve a aparecer.
let verDescartados = false;
// "A quién buscar" es larga: se divide en tramos según cuánto llevan sin volver,
// se muestran de a 10 y se puede buscar por mascota o dueño.
const TRAMOS_BUSCAR = [
  { id: "recientes", nombre: "Hasta 30 días", entra: (d) => d <= 30 },
  { id: "meses", nombre: "1 a 3 meses", entra: (d) => d > 30 && d <= 90 },
  { id: "viejos", nombre: "Más de 3 meses", entra: (d) => d > 90 },
];
const PASO_BUSCAR = 10;
let tramoBuscar = null;   // null = el primero que tenga gente; "todos" = sin filtro de tiempo
let grupoBuscar = "todos"; // servicio de recordatorio (Spa, Desparasitación, Antipulgas…) o "todos"
let textoBuscar = "";
let cuantosBuscar = PASO_BUSCAR;
const claveDescarte = (x) => `${x.mascota_id}|${x.grupo}|${x.ultima_fecha}`;

/* ---------- La jornada: saludo, resumen y línea de tiempo ---------- */
function saludoDelDia() {
  const hora = Number(new Date().toLocaleString("en-GB", { timeZone: ZONA, hour: "2-digit", hourCycle: "h23" }));
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  const nombre = primerNombre(nombreUsuario());
  return nombre ? `${saludo}, ${nombre}` : saludo;
}

// precioCita(c) viene de agenda.js
const cuenta = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Une partes como en una frase: "a", "a y b", "a, b y c".
function enFrase(partes) {
  return partes.length < 2 ? partes.join("") : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

// Una frase con lo importante del día, en lugar de recuadros con cifras.
function resumenDelDia(citas, serviciosMes) {
  const fecha = fechaLarga().replace(",", "");
  let texto = `Es ${esc(fecha)}. `;
  if (!citas.length) {
    texto += "No tienes citas para hoy.";
  } else {
    const hechas = citas.filter((c) => c.estado === "realizada").length;
    const faltan = citas.length - hechas;
    const partes = [];
    if (hechas) partes.push(hechas === 1 ? "una ya terminó" : `${hechas} ya terminaron`);
    if (faltan) partes.push(faltan === 1 ? "queda una por atender" : `quedan ${faltan} por atender`);
    texto += `Tienes <strong>${cuenta(citas.length, "cita", "citas")}</strong>: ${enFrase(partes)}.`;
    const porCobrar = citas.filter((c) => c.estado === "pendiente").reduce((suma, c) => suma + (Number(precioCita(c)) || 0), 0);
    if (porCobrar) texto += ` Faltan <strong>${dinero(porCobrar)}</strong> por cobrar.`;
  }
  if (serviciosMes) texto += serviciosMes === 1 ? " En el mes va 1 servicio." : ` En el mes van ${serviciosMes} servicios.`;
  return texto;
}

// Cifras del día como 4 tarjetas grandes: citas, por atender, cobrado y por cobrar.
function htmlCifrasHoy(citas) {
  const activas = citas.filter((c) => c.estado !== "cancelada");
  const porAtender = activas.filter((c) => c.estado === "pendiente");
  const cobrado = activas.filter((c) => c.estado === "realizada").reduce((s, c) => s + (Number(c.precio_cobrado) || 0), 0);
  const porCobrar = porAtender.reduce((s, c) => s + (Number(precioCita(c)) || 0), 0);
  const tarjeta = (titulo, valor, clase = "") => `<div class="cifra${clase}"><span>${titulo}</span><b>${valor}</b></div>`;
  return `<div class="cifras-hoy">
    ${tarjeta("Citas de hoy", activas.length)}${tarjeta("Por atender", porAtender.length, porAtender.length ? " marca" : "")}
    ${tarjeta("Cobrado", dinero(cobrado), cobrado ? " bien" : "")}${tarjeta("Por cobrar", dinero(porCobrar))}</div>`;
}

// Tarjetas que se abren y se cierran (Cumpleaños, A quién buscar, Nómina). Se recuerda cómo las dejó cada persona.
const PLEGABLES_INICIO = { "h-cumples": true, "h-buscar": false, "h-nomina-caja": false };
function plegableAbierto(id) {
  try { const g = JSON.parse(localStorage.getItem("vital.plegables") || "{}"); if (id in g) return !!g[id]; } catch (error) { /* sin almacenamiento */ }
  return PLEGABLES_INICIO[id];
}
function recordarPlegables() {
  $$("details.tarjeta-plegable").forEach((d) => d.addEventListener("toggle", () => {
    try {
      const g = JSON.parse(localStorage.getItem("vital.plegables") || "{}");
      g[d.id] = d.open;
      localStorage.setItem("vital.plegables", JSON.stringify(g));
    } catch (error) { /* sin almacenamiento */ }
  }));
}
const abiertoSi = (id) => (plegableAbierto(id) ? " open" : "");

// Tarjeta de Nómina: se muestra solo si hay avisos; cerrada, dice en una línea de qué se trata.
function actualizarPlegableNomina() {
  const caja = $("#h-nomina-caja"), cuerpo = $("#h-nomina");
  if (!caja || !cuerpo) return;
  const avisos = $$(".aviso-nomina", cuerpo);
  caja.hidden = !avisos.length;
  $("#h-cuantos-nomina").textContent = avisos.length ? `(${avisos.length})` : "";
  $("#h-resumen-nomina").textContent = avisos.map((a) => (a.querySelector("strong") || a).textContent.replace(/:$/, "")).join(" · ");
}

// Citas del día en una línea de tiempo. Todas tienen la misma altura (no se usa la duración).
// La cita "actual" es la última pendiente cuya hora ya llegó: se resalta y su botón Terminar es el principal.
function htmlJornada(citas) {
  if (!citas.length) return '<p class="suave jornada-vacia">No tienes citas para hoy.</p>';
  const ahora = Date.now();
  const yaEmpezaron = citas.filter((c) => Date.parse(c.fecha_hora) <= ahora);
  const pendientesQueLlegaron = yaEmpezaron.filter((c) => c.estado === "pendiente");
  const actual = pendientesQueLlegaron.length ? pendientesQueLlegaron[pendientesQueLlegaron.length - 1] : null;

  let html = "";
  citas.forEach((c) => {
    const [hora, ...ampm] = horaTexto(c.fecha_hora).split(" ");
    const hecha = c.estado === "realizada";
    const esActual = actual && c.id === actual.id;
    const detalle = [c.servicio ?? "Sin servicio", c.guia ? `guía ${c.guia}` : ""].filter(Boolean).join(", ");
    const acciones = hecha
      ? `<button class="btn chico alt" data-recoger="${c.id}" title="Avisar por WhatsApp que ya puede recogerlo">Avisar</button>${botonMenu(c.id)}`
      : `<button class="btn chico${esActual ? "" : " alt"}" data-terminar="${c.id}">${esActual ? icono("check", { tam: 16 }) : ""}Terminar</button>${botonMenu(c.id)}`;
    html += `<div class="jornada-cita${hecha ? " hecha" : ""}${esActual ? " actual" : ""}">
      <div class="jornada-hora" aria-label="${esc(horaTexto(c.fecha_hora))}"><b>${esc(hora)}</b><span>${esc(ampm.join(" "))}</span></div>
      <div class="jornada-punto" aria-hidden="true">${hecha ? icono("check", { tam: 10 }) : ""}</div>
      <div class="jornada-datos">
        <div class="jornada-titulo">${iconoEspecie(c.especie)}<button class="enlace jornada-nombre" data-ficha="${c.mascota_id}" title="Ver ficha e historial">${esc(c.mascota)}</button>
          ${c.medicado ? '<span class="nota-cita medicado">Medicado</span>' : ""}
          ${hecha ? '<span class="nota-cita terminada">Terminada</span>' : ""}</div>
        <div class="jornada-sub">De ${esc(c.cliente)}. ${esc(detalle)}.</div>
      </div>
      <div class="jornada-der"><span class="jornada-precio">${dinero(precioCita(c))}</span><span class="jornada-acciones">${acciones}</span></div>
    </div>`;
  });
  return html;
}

// Saca una mascota de "A quién buscar hoy" hasta su próximo servicio.
// motivo: "descartado" (botón ✕) o "whatsapp" (ya se le escribió). Si la base aún no tiene la columna motivo (v21), se guarda sin ella.
async function sacarDeLaLista(p, motivo = "descartado") {
  const datos = { mascota_id: p.mascota_id, grupo: p.grupo, ultima_fecha: p.ultima_fecha };
  try {
    return await q(db.from("pendientes_descartados").insert({ ...datos, motivo }).select("id"));
  } catch (error) {
    if (!/motivo/i.test(String(error && error.message))) throw error;
    return q(db.from("pendientes_descartados").insert(datos).select("id"));
  }
}

async function descartarPendiente(p) {
  try {
    const filas = await sacarDeLaLista(p, "descartado");
    await cargarHoy();
    aviso(`${p.mascota} salió de la lista hasta su próximo servicio.`, false, {
      texto: "Deshacer",
      alHacer: () => restaurarPendiente(filas[0].id),
    });
  } catch (error) {
    aviso(mensajeError(error), true);
  }
}

// Al tocar WhatsApp: se abre el chat y la mascota sale sola de la lista (con opción de deshacer).
async function escribirPorWhatsApp(p, mensaje) {
  window.open(enlaceWhatsApp(p.telefono, mensaje), "_blank", "noopener");
  try {
    const filas = await sacarDeLaLista(p, "whatsapp");
    await cargarHoy();
    aviso(`Le escribiste a ${primerNombre(p.cliente)}: ${p.mascota} salió de la lista hasta su próximo servicio.`, false, {
      texto: "Deshacer",
      alHacer: () => restaurarPendiente(filas[0].id),
    });
  } catch (error) {
    aviso(mensajeError(error), true);
  }
}

/* ---------- Cumpleaños esta semana (v25) ---------- */
let verFelicitados = false;
// Cumpleaños de esta semana por mascota (para subirlas en "A quién buscar"). Se piden una sola vez al abrir Hoy.
let cumplesSemana = new Map();
let promesaCumples = Promise.resolve();
async function cargarCumples() {
  const caja = $("#h-cumples");
  if (!caja) return;
  let lista;
  try { lista = await q(db.rpc("cumpleanos_proximos", { p_dias: 7 })); } catch (error) { cumplesSemana = new Map(); caja.hidden = true; return; } // base sin v25
  cumplesSemana = new Map(lista.map((p) => [p.mascota_id, p]));
  if (!$("#h-cumples")) return; // cambiaste de pantalla
  // Con sedes: cada sede felicita a las mascotas cuyo último servicio fue en ella (como A quién buscar)
  if (estado.conSedes && estado.sede) lista = lista.filter((p) => p.ultima_sede_id == null || p.ultima_sede_id === estado.sede.id);
  const porFelicitar = lista.filter((p) => !p.felicitado_id), felicitados = lista.filter((p) => p.felicitado_id);
  caja.hidden = !lista.length;
  if (!lista.length) { caja.innerHTML = ""; return; }
  const cuando = (p) => textoCuandoCumple({ fecha: p.cumple, dias: p.dias_faltan });
  caja.innerHTML = `<summary><h2 id="h-titulo-cumples">${icono("pastel", { tam: 20 })} Cumpleaños esta semana <span class="suave">${porFelicitar.length ? `(${porFelicitar.length})` : ""}</span></h2>
    <span class="plegable-resumen">${esc(porFelicitar.map((p) => p.mascota).join(", ") || "Ya felicitaste a todos")}</span>${icono("bajar", { tam: 18, clase: "ico plegable-flecha" })}</summary>
    <div class="plegable-cuerpo">
    ${porFelicitar.length ? porFelicitar.map((p) => `<div class="buscar-item cumple-item${p.dias_faltan === 0 ? " es-hoy" : ""}">
        <div class="buscar-datos">
          <div class="buscar-titulo">${iconoEspecie(p.especie, 19)}<button class="enlace buscar-nombre" data-ficha="${p.mascota_id}" title="Ver ficha e historial">${esc(p.mascota)}</button></div>
          <div class="buscar-sub">${p.dias_faltan === 0 ? '<span class="retraso hoy">¡Hoy!</span> ' : ""}Cumple ${esc(textoAnios(p.anios))} ${esc(cuando(p))}. De ${esc(p.cliente)}.</div>
        </div>
        <div class="buscar-acciones">
          <button class="btn chico wa solo-icono" data-felicitar="${p.mascota_id}" title="Felicitar por WhatsApp" aria-label="Felicitar a ${esc(p.mascota)} por WhatsApp"${p.telefono ? "" : " disabled"}>${icono("whatsapp", { tam: 18 })}</button>
          <button class="btn chico alt" data-agendar-cumple="${p.mascota_id}">Agendar</button>
        </div></div>`).join("")
      : '<p class="suave">Ya felicitaste a todos los de esta semana.</p>'}
    ${felicitados.length ? `<label class="casilla"><input type="checkbox" id="h-ver-felicitados"${verFelicitados ? " checked" : ""}>
      Ver los ya felicitados (${felicitados.length})</label>
      ${verFelicitados ? felicitados.map((p) => `<div class="item descartado">
        <div><button class="enlace" data-ficha="${p.mascota_id}">${esc(p.mascota)}</button>
          <span class="suave">${esc(p.cliente)} · Felicitado el ${esc(fechaCorta(p.felicitado_en))}${p.felicitado_por ? ` · ${esc(String(p.felicitado_por).replace(/\s*\(.*\)$/, ""))}` : ""}</span></div>
        <button class="btn chico alt" data-desfelicitar="${p.felicitado_id}">Volver a la lista</button></div>`).join("") : ""}` : ""}</div>`;

  const de = (id) => lista.find((p) => p.mascota_id === Number(id));
  $$("[data-felicitar]", caja).forEach((b) => b.addEventListener("click", () => felicitar(de(b.dataset.felicitar))));
  $$("[data-agendar-cumple]", caja).forEach((b) => b.addEventListener("click", () => {
    const p = de(b.dataset.agendarCumple);
    estado.agendarPrefill = { mascota: p.mascota, telefono: p.telefono };
    location.hash = "#/agendar";
  }));
  $$("[data-ficha]", caja).forEach((b) => b.addEventListener("click", () => abrirFichaEnDialogo(Number(b.dataset.ficha), () => { cargarCumples(); return cargarHoy(); })));
  $$("[data-desfelicitar]", caja).forEach((b) => b.addEventListener("click", () => desfelicitar(Number(b.dataset.desfelicitar))));
  const casilla = $("#h-ver-felicitados");
  if (casilla) casilla.addEventListener("change", (e) => { verFelicitados = e.target.checked; cargarCumples(); });
}

// Felicitar: abre WhatsApp con el mensaje y la mascota sale de la lista (con opción de deshacer).
async function felicitar(p) {
  window.open(enlaceWhatsApp(p.telefono, mensajeCumple(p)), "_blank", "noopener");
  try {
    const filas = await q(db.from("cumpleanos_felicitados").insert({ mascota_id: p.mascota_id, cumple: p.cumple }).select("id"));
    await cargarCumples();
    aviso(`Felicitaste a ${p.mascota}: salió de la lista de cumpleaños.`, false, { texto: "Deshacer", alHacer: () => desfelicitar(filas[0].id) });
  } catch (error) {
    if (/duplicate|unique|23505/i.test(String(error && (error.code || error.message)))) { await cargarCumples(); return; } // otra persona ya lo felicitó
    aviso(mensajeError(error), true);
  }
}

async function desfelicitar(id) {
  try {
    await q(db.from("cumpleanos_felicitados").delete().eq("id", id));
    await cargarCumples();
  } catch (error) {
    aviso(mensajeError(error), true);
  }
}

async function restaurarPendiente(idDescarte) {
  try {
    await q(db.from("pendientes_descartados").delete().eq("id", idDescarte));
    await cargarHoy();
  } catch (error) {
    aviso(mensajeError(error), true);
  }
}

async function cargarHoy() {
  const hoy = hoyISO();
  const mes = hoy.slice(0, 8) + "01";
  let citas, todosPendientes, serviciosMes, descartes = [];
  try {
    [citas, todosPendientes, serviciosMes] = await Promise.all([
      q(conSede(db.from("agenda").select("*"))
        .gte("fecha_hora", inicioDiaBogota(hoy)).lt("fecha_hora", inicioDiaBogota(sumarDias(hoy, 1)))
        .neq("estado", "cancelada").order("fecha_hora")),
      moduloActivo("recordatorios")
        ? q(db.from("pendientes").select("*").order("dias_de_retraso", { ascending: false }))
        : Promise.resolve([]),
      contar(conSede(db.from("servicios").select("id", { count: "exact", head: true })).gte("fecha", mes)),
    ]);
  } catch (error) {
    mostrarError($("#h-citas"), error);
    return;
  }
  try {
    try {
      descartes = await q(db.from("pendientes_descartados").select("id,mascota_id,grupo,ultima_fecha,motivo,creado_en,creado_por"));
    } catch (error) { // la base aún no tiene v21
      descartes = await q(db.from("pendientes_descartados").select("id,mascota_id,grupo,ultima_fecha"));
    }
  } catch (error) { /* si la tabla aún no existe, se muestran todos */ }
  // Mascotas que YA tienen una cita pendiente (de hoy en adelante) para ese mismo grupo de servicios:
  // no hay que buscarlas, ya vienen. Una cita sin servicio cuenta para todos los grupos.
  let yaAgendadas = new Set();
  if (todosPendientes.length) {
    try {
      const [proximas, tipos, grupos] = await Promise.all([
        q(db.from("citas").select("mascota_id,tipo_id").eq("estado", "pendiente").gte("fecha_hora", inicioDiaBogota(hoy))),
        q(db.from("tipos_servicio").select("id,grupo_id")),
        q(db.from("grupos_recordatorio").select("id,nombre")),
      ]);
      const grupoDeTipo = new Map(tipos.map((t) => [t.id, (grupos.find((g) => g.id === t.grupo_id) || {}).nombre]));
      yaAgendadas = new Set(proximas.map((c) => `${c.mascota_id}|${c.tipo_id ? grupoDeTipo.get(c.tipo_id) ?? "*" : "*"}`));
    } catch (error) { /* si falla, se muestran todos como antes */ }
  }
  const tieneCita = (p) => yaAgendadas.has(`${p.mascota_id}|${p.grupo}`) || yaAgendadas.has(`${p.mascota_id}|*`);
  todosPendientes = todosPendientes.filter((p) => !tieneCita(p));
  if (!$("#h-citas")) return; // cambiaste de pantalla

  // Con sedes: cada sede busca a los clientes cuyo último servicio fue en ella.
  if (estado.conSedes && estado.sede) todosPendientes = todosPendientes.filter((p) => p.ultima_sede_id == null || p.ultima_sede_id === estado.sede.id);
  const descarteDe = new Map(descartes.map((d) => [claveDescarte(d), d]));
  const idDescarte = new Map(descartes.map((d) => [claveDescarte(d), d.id]));
  await promesaCumples.catch(() => {});
  // Quien cumple años esta semana va primero (más cerca del cumpleaños, primero); el resto sigue en su orden.
  const cumpleDe = (p) => cumplesSemana.get(p.mascota_id);
  const pendientes = todosPendientes.filter((p) => !idDescarte.has(claveDescarte(p)))
    .map((p, i) => [p, i]).sort(([a, i], [b, j]) => {
      const ca = cumpleDe(a), cb = cumpleDe(b);
      if (ca && cb) return ca.dias_faltan - cb.dias_faltan || i - j;
      return ca ? -1 : cb ? 1 : i - j;
    }).map(([p]) => p);
  const descartados = todosPendientes.filter((p) => idDescarte.has(claveDescarte(p)));

  // Cifras del día: citas, pendientes, realizadas, lo cobrado y lo que falta por cobrar
  if ($("#h-cifras")) $("#h-cifras").innerHTML = htmlCifrasHoy(citas);
  $("#h-citas").innerHTML = htmlJornada(citas);

  $$("[data-terminar]", $("#h-citas")).forEach((b) => b.addEventListener("click", () =>
    abrirTerminarCita(citas.find((c) => c.id === Number(b.dataset.terminar)), cargarHoy)));
  $$("[data-recoger]", $("#h-citas")).forEach((b) => b.addEventListener("click", () =>
    abrirAvisoRecoger(citas.find((c) => c.id === Number(b.dataset.recoger)))));
  $$("[data-recordar]", $("#h-citas")).forEach((b) => b.addEventListener("click", () =>
    abrirRecordatorioCita(citas.find((c) => c.id === Number(b.dataset.recordar)))));
  $$("[data-menu]", $("#h-citas")).forEach((b) => b.addEventListener("click", () =>
    abrirMenu(b, opcionesCita(citas.find((c) => c.id === Number(b.dataset.menu)), cargarHoy))));

  if (!$("#h-pendientes")) return; // el plan no incluye recordatorios
  $("#h-cuantos-buscar").textContent = pendientes.length ? `(${pendientes.length})` : "";
  $("#h-resumen-buscar").textContent = pendientes.length
    ? pendientes.slice(0, 3).map((p) => `${p.mascota} (${p.dias_de_retraso <= 0 ? "le toca hoy" : cuenta(p.dias_de_retraso, "día", "días") + " tarde"})`).join(", ") + (pendientes.length > 3 ? "…" : "")
    : "Nadie por buscar por ahora.";
  // Dos listas desplegables: tiempo sin volver y servicio. Los números de cada una tienen en cuenta la otra.
  const grupos = [...new Set(pendientes.map((p) => p.grupo))].sort(comparar);
  if (grupoBuscar !== "todos" && !grupos.includes(grupoBuscar)) grupoBuscar = "todos";
  const deGrupo = (p) => grupoBuscar === "todos" || p.grupo === grupoBuscar;
  const deTramo = (p) => tramoBuscar === "todos" || TRAMOS_BUSCAR.find((t) => t.id === tramoBuscar).entra(p.dias_de_retraso);
  if (!tramoBuscar || (tramoBuscar !== "todos" && !pendientes.some((p) => deGrupo(p) && deTramo(p)))) {
    const conGente = TRAMOS_BUSCAR.find((t) => pendientes.some((p) => deGrupo(p) && t.entra(p.dias_de_retraso)));
    tramoBuscar = conGente ? conGente.id : "todos";
  }
  const pintarFiltros = () => {
    const nTramo = (t) => pendientes.filter((p) => deGrupo(p) && t.entra(p.dias_de_retraso)).length;
    const nGrupo = (g) => pendientes.filter((p) => deTramo(p) && (g === "todos" || p.grupo === g)).length;
    $("#h-buscar-controles").innerHTML = pendientes.length ? `
      <div class="filtros-buscar">
        <div><label for="h-tramo">Tiempo sin volver</label>
          <select id="h-tramo"><option value="todos"${tramoBuscar === "todos" ? " selected" : ""}>Todos (${pendientes.filter(deGrupo).length})</option>
          ${TRAMOS_BUSCAR.map((t) => `<option value="${t.id}"${t.id === tramoBuscar ? " selected" : ""}>${t.nombre} (${nTramo(t)})</option>`).join("")}</select></div>
        <div><label for="h-grupo">Servicio</label>
          <select id="h-grupo"><option value="todos"${grupoBuscar === "todos" ? " selected" : ""}>Todos (${nGrupo("todos")})</option>
          ${grupos.map((g) => `<option value="${esc(g)}"${g === grupoBuscar ? " selected" : ""}>${esc(g)} (${nGrupo(g)})</option>`).join("")}</select></div>
      </div>
      <input type="search" id="h-buscar-texto" class="buscar-lista" placeholder="Buscar mascota o dueño en la lista" value="${esc(textoBuscar)}" aria-label="Buscar en A quién buscar">` : "";
  };
  pintarFiltros();

  const pintarPendientes = () => {
    const texto = sinTildes(textoBuscar);
    // Con texto se busca en toda la lista (sin importar el tiempo), respetando el servicio elegido.
    const lista = texto
      ? pendientes.filter((p) => deGrupo(p) && sinTildes(`${p.mascota} ${p.cliente}`).includes(texto))
      : pendientes.filter((p) => deGrupo(p) && deTramo(p));
    const visibles = lista.slice(0, cuantosBuscar);
    $("#h-pendientes").innerHTML = !pendientes.length ? '<p class="suave">Nadie por buscar por ahora.</p>'
      : !lista.length ? `<p class="suave">Nadie coincide con «${esc(textoBuscar)}».</p>`
      : visibles.map((p) => {
      const i = pendientes.indexOf(p);
      const retraso = p.dias_de_retraso;
      // Urgencia: toca hoy (azul), hasta 30 días (amarillo), más de 30 días (rojo).
      const urgencia = retraso <= 0 ? "hoy" : retraso <= 30 ? "leve" : "atrasada";
      const cuando = retraso <= 0 ? "le toca hoy" : `${cuenta(retraso, "día", "días")} tarde`;
      return `<div class="buscar-item">
        <div class="buscar-datos">
          <div class="buscar-titulo">${iconoEspecie(p.especie, 19)}<button class="enlace buscar-nombre" data-ficha="${p.mascota_id}" title="Ver ficha e historial">${esc(p.mascota)}</button>${cumpleDe(p) ? htmlEtiquetaCumple(cumpleDe(p).fecha_nacimiento) : ""}</div>
          <div class="buscar-sub">De ${esc(p.cliente)}, ${esc(p.grupo.toLowerCase())}, <span class="retraso ${urgencia}">${cuando}</span>. Vino el ${esc(fechaTexto(p.ultima_fecha))}.</div>
        </div>
        <div class="buscar-acciones">
          <button class="btn chico wa solo-icono" data-whatsapp="${i}" title="Escribirle por WhatsApp" aria-label="Escribirle por WhatsApp a ${esc(p.cliente)}">${icono("whatsapp", { tam: 18 })}</button>
          <button class="btn chico alt" data-agendar="${i}">Agendar</button>
          <button class="btn chico alt solo-icono" data-descartar="${i}" title="Descartar: quitar de esta lista hasta su próximo servicio" aria-label="Descartar ${esc(p.mascota)}">✕</button>
        </div></div>`;
    }).join("");
    const faltan = lista.length - visibles.length;
    $("#h-buscar-mas").innerHTML = faltan > 0
      ? `<button type="button" class="btn alt chico ver-mas" id="h-ver-mas">Ver ${Math.min(PASO_BUSCAR, faltan)} más <span class="suave">(quedan ${faltan})</span></button>` : "";
    const verMas = $("#h-ver-mas");
    if (verMas) verMas.addEventListener("click", () => { cuantosBuscar += PASO_BUSCAR; pintarPendientes(); });
    conectarPendientes();
  };

  // Botones de cada persona (se conectan cada vez que se pinta la lista)
  const conectarPendientes = () => {
    $$("[data-descartar]", $("#h-pendientes")).forEach((b) => b.addEventListener("click", () =>
      descartarPendiente(pendientes[Number(b.dataset.descartar)])));
    $$("[data-ficha]", $("#h-pendientes")).forEach((b) => b.addEventListener("click", () =>
      abrirFichaEnDialogo(Number(b.dataset.ficha), cargarHoy)));
    $$("[data-whatsapp]", $("#h-pendientes")).forEach((b) => b.addEventListener("click", () => {
      const p = pendientes[Number(b.dataset.whatsapp)];
      const mensaje = `¡Hola, ${primerNombre(p.cliente)}!

Recibe un cordial saludo de parte de ${nombreNegocio()}.

Queremos agradecerte por permitirnos cuidar y consentir a ${p.mascota} en su última visita el ${fechaMensaje(p.ultima_fecha)}. ¡Fue un placer atenderlos!

Nos encantaría volver a recibir a tu peludito para su próximo servicio de ${p.grupo.toLowerCase()}.

Esperamos verlos muy pronto y seguir compartiendo momentos especiales con ustedes.

¿Te gustaría agendar una cita para esta semana?`;
      escribirPorWhatsApp(p, mensaje);
    }));
    $$("[data-agendar]", $("#h-pendientes")).forEach((b) => b.addEventListener("click", () => {
      const p = pendientes[Number(b.dataset.agendar)];
      estado.agendarPrefill = { mascota: p.mascota, telefono: p.telefono };
      location.hash = "#/agendar";
    }));
  };

  // Al cambiar una lista se vuelven a contar las dos y se pinta la lista desde el principio
  const conectarFiltros = () => {
    const tramo = $("#h-tramo"), grupo = $("#h-grupo"), caja = $("#h-buscar-texto");
    if (tramo) tramo.addEventListener("change", () => { tramoBuscar = tramo.value; cuantosBuscar = PASO_BUSCAR; pintarFiltros(); conectarFiltros(); pintarPendientes(); });
    if (grupo) grupo.addEventListener("change", () => { grupoBuscar = grupo.value; cuantosBuscar = PASO_BUSCAR; pintarFiltros(); conectarFiltros(); pintarPendientes(); });
    if (caja) caja.addEventListener("input", () => { textoBuscar = caja.value; cuantosBuscar = PASO_BUSCAR; pintarPendientes(); });
  };
  conectarFiltros();
  pintarPendientes();

  // Descartados: se pueden ver y volver a poner en la lista.
  // Salieron de la lista: por WhatsApp (ya se les escribió) o descartados a mano. Se pueden volver a poner.
  const porWhatsApp = descartados.filter((p) => (descarteDe.get(claveDescarte(p)) || {}).motivo === "whatsapp").length;
  const comoSalio = (p) => {
    const d = descarteDe.get(claveDescarte(p)) || {};
    const cuando = d.creado_en ? ` el ${fechaCorta(diaDe(d.creado_en))}` : "";
    const quien = d.creado_por ? ` · ${String(d.creado_por).replace(/\s*\(.*\)$/, "")}` : "";
    return d.motivo === "whatsapp" ? `Le escribiste${cuando}${quien}` : `Descartado${cuando}${quien}`;
  };
  $("#h-descartados").innerHTML = descartados.length ? `
    <label class="casilla"><input type="checkbox" id="h-ver-descartados"${verDescartados ? " checked" : ""}>
      Ver los que salieron de la lista (${descartados.length}${porWhatsApp ? `: ${porWhatsApp} por WhatsApp` : ""})</label>
    ${verDescartados ? descartados.map((p) => `<div class="item descartado">
      <div><button class="enlace" data-ficha="${p.mascota_id}">${esc(p.mascota)}</button>
        <span class="suave">${esc(p.cliente)} · ${esc(comoSalio(p))}</span></div>
      <button class="btn chico alt" data-restaurar="${idDescarte.get(claveDescarte(p))}">Volver a la lista</button></div>`).join("") : ""}` : "";
  const casillaDescartados = $("#h-ver-descartados");
  if (casillaDescartados) casillaDescartados.addEventListener("change", (e) => { verDescartados = e.target.checked; cargarHoy(); });
  $$("[data-restaurar]", $("#h-descartados")).forEach((b) => b.addEventListener("click", () =>
    restaurarPendiente(Number(b.dataset.restaurar))));
  $$("[data-ficha]", $("#h-citas")).forEach((b) => b.addEventListener("click", () =>
    abrirFichaEnDialogo(Number(b.dataset.ficha), cargarHoy)));
  $$("[data-ficha]", $("#h-descartados")).forEach((b) => b.addEventListener("click", () =>
    abrirFichaEnDialogo(Number(b.dataset.ficha), cargarHoy)));
}

PANTALLAS.hoy = {
  // Cabeza con saludo, fecha y UN botón principal (Agendar cita); 4 cifras; a la izquierda las citas y
  // a la derecha tarjetas que se abren y se cierran (Cumpleaños, A quién buscar, Nómina).
  html: () => {
    const conRecordatorios = moduloActivo("recordatorios");
    const conNomina = esAdmin() && moduloActivo("nomina");
    const agendar = MENU.find((m) => m.clave === "agendar");
    return `<header class="hoy-cabeza">
      <div><h1 id="h-saludo">${esc(saludoDelDia())}</h1><p class="suave hoy-fecha">${esc(primeraMayusculaHoy(fechaLarga()))}</p></div>
      ${agendar && puedeVer(agendar) ? `<a class="btn" href="#/agendar">${icono("mas", { tam: 18 })} Agendar cita</a>` : ""}
    </header>
    <div id="h-cifras"></div>
    <div id="h-renovacion"></div>
    <div class="hoja-hoy${conRecordatorios || conNomina ? "" : " sin-lado"}">
      <section class="jornada tarjeta-hoy" aria-labelledby="h-titulo-citas">
        <h2 id="h-titulo-citas">Citas de hoy</h2>
        <div id="h-citas" class="jornada-riel"><p class="suave">Cargando…</p></div>
      </section>
      ${conRecordatorios || conNomina ? `<div class="lado-hoy">
        ${conRecordatorios ? `<details id="h-cumples" class="tarjeta-plegable cumples-hoy" aria-labelledby="h-titulo-cumples" hidden${abiertoSi("h-cumples")}></details>
        <details id="h-buscar" class="tarjeta-plegable"${abiertoSi("h-buscar")}>
          <summary><h2 id="h-titulo-buscar">A quién buscar hoy <span class="suave" id="h-cuantos-buscar"></span></h2>
            <span class="plegable-resumen" id="h-resumen-buscar">Cargando…</span>${icono("bajar", { tam: 18, clase: "ico plegable-flecha" })}</summary>
          <div class="plegable-cuerpo">
            <p class="suave lado-ayuda">Clientes a los que ya les toca volver.</p>
            <div id="h-buscar-controles"></div>
            <div id="h-pendientes" class="lista-buscar"><p class="suave">Cargando…</p></div>
            <div id="h-buscar-mas"></div>
            <div id="h-descartados" class="descartados"></div>
          </div></details>` : ""}
        ${conNomina ? `<details id="h-nomina-caja" class="tarjeta-plegable" hidden${abiertoSi("h-nomina-caja")}>
          <summary><h2>Nómina <span class="suave" id="h-cuantos-nomina"></span></h2>
            <span class="plegable-resumen" id="h-resumen-nomina"></span>${icono("bajar", { tam: 18, clase: "ico plegable-flecha" })}</summary>
          <div class="plegable-cuerpo" id="h-nomina"></div></details>` : '<div id="h-nomina" hidden></div>'}
      </div>` : '<div id="h-nomina" hidden></div>'}
    </div>`;
  },
  despues: () => {
    avisoRenovacion();
    recordarPlegables();
    if (typeof avisosNominaHoy === "function") Promise.resolve(avisosNominaHoy()).then(actualizarPlegableNomina).catch(() => {});
    promesaCumples = moduloActivo("recordatorios") ? cargarCumples() : Promise.resolve();
    return cargarHoy();
  },
};
const primeraMayusculaHoy = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);

// Recordatorio suave para el administrador: 3 días antes de renovar el plan, o si quedó pendiente.
// Se puede cerrar (vuelve a salir al otro día si sigue pendiente).
async function avisoRenovacion() {
  const caja = $("#h-renovacion");
  if (!caja || estado.rol !== "administrador") return;
  let datos = null;
  try { datos = (await q(db.rpc("mi_suscripcion")))[0] || null; } catch (error) { return; }
  if (!datos || !datos.proximo_pago || !$("#h-renovacion")) return;
  const est = estadoPago(datos.proximo_pago);
  if (!est.aviso) return;
  const clave = `dalu-vital-renovacion-${estado.negocio ? estado.negocio.id : 0}-${datos.proximo_pago}-${est.dias < 0 ? hoyISO() : ""}`;
  try { if (localStorage.getItem(clave)) return; } catch (error) { /* sin almacenamiento: se muestra */ }
  const texto = esc(textoAvisoPago(datos.proximo_pago, datos.plan || ""));
  caja.innerHTML = `<div class="aviso-fijo aviso-renovacion${est.dias < 0 ? " atrasada" : ""}" role="status">
    <span class="aviso-con-icono">${icono(est.dias < 0 ? "alerta" : "campana", { tam: 18 })} ${texto}</span>
    <span class="acciones-tabla"><a class="btn chico" href="#/suscripcion">Ver cómo pagar</a>
    <button type="button" class="btn alt chico" id="h-renovacion-cerrar" aria-label="Cerrar aviso">✕</button></span></div>`;
  $("#h-renovacion-cerrar").addEventListener("click", () => {
    try { localStorage.setItem(clave, "1"); } catch (error) { /* nada */ }
    caja.innerHTML = "";
  });
}