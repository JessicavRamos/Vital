"use strict";

/* =====================================================================
   AGENDAR CITA: reconoce si la mascota ya vino (por cualquiera de los dos
   teléfonos), sugiere el precio y guarda sola al cliente y la mascota.
   ===================================================================== */

let A = null; // estado de esta pantalla

const necesitaBano = () => {
  const tipo = A.tipos.find((t) => t.id === Number($("#a-servicio").value));
  return !!tipo && SERVICIOS_CON_BANO.includes(tipo.nombre);
};
const recargoActual = () => (necesitaBano() && $("#a-medicado").checked ? (Number($("#a-recargo").value) || 0) : 0);

// Fecha de nacimiento escrita en el formulario y si la mascota será bebé el día de la cita
const nacimientoCita = () => ($("#a-nacimiento") ? $("#a-nacimiento").value : (A.sel && A.sel.fecha_nacimiento) || "");
const esBebeCita = () => bebeDisponible() && esBebe(nacimientoCita(), ($("#a-dia") && $("#a-dia").value) || hoyISO());

function reiniciarPrecio() {
  A.precioEditado = false;
  A.recargoEditado = false;
}

function llenarRazas(forzada) {
  const especie = $("#a-especie").value;
  const actual = forzada !== undefined ? forzada : ($("#a-raza").value ? Number($("#a-raza").value) : null);
  $("#a-raza").innerHTML = '<option value="">(sin raza definida)</option>' +
    A.razas.filter((r) => r.especie === especie)
      .map((r) => `<option value="${r.id}"${r.id === actual ? " selected" : ""}>${esc(r.nombre)}</option>`).join("");
}

function ajustarBloqueMedicado() {
  const si = necesitaBano();
  $("#a-bloque").hidden = !si;
  const casilla = $("#a-medicado");
  if (!si && casilla.checked) {
    casilla.checked = false;
    casilla.dispatchEvent(new Event("change")); // resta el recargo del precio
  }
}

/* ---------- Día y hora ---------- */
async function pintarDia() {
  const dia = $("#a-dia").value;
  $$("[data-dia]").forEach((b) =>
    b.setAttribute("aria-pressed", String(sumarDias(hoyISO(), Number(b.dataset.dia)) === dia)));
  $("#a-dia-texto").textContent = dia ? diaTexto(dia) : "";
  if (!dia) return;
  try {
    const citas = await q(conSede(db.from("agenda").select("fecha_hora,mascota"))
      .gte("fecha_hora", inicioDiaBogota(dia)).lt("fecha_hora", inicioDiaBogota(sumarDias(dia, 1)))
      .neq("estado", "cancelada").order("fecha_hora"));
    if (!$("#a-dia") || $("#a-dia").value !== dia) return;
    $("#a-ocupadas").textContent = citas.length
      ? "Ese día ya tienes: " + citas.map((c) => `${horaTexto(c.fecha_hora)} ${c.mascota}`).join(" · ")
      : "Ese día no tienes citas todavía.";
  } catch (error) { /* es solo una ayuda */ }
}

// En el celular la ficha («ya vino antes», precio, historial) va justo debajo de mascota y teléfono;
// en computador, a la derecha. Se mueve el mismo elemento (sus botones siguen funcionando).
const CELULAR_AGENDAR = window.matchMedia("(max-width: 860px)");
function colocarFichaAgendar() {
  const ficha = $("#a-ficha"), hoja = $(".hoja-agendar"), sugerencias = $("#a-sugerencias");
  if (!ficha || !hoja || !sugerencias) return;
  if (CELULAR_AGENDAR.matches) { if (ficha.previousElementSibling !== sugerencias) sugerencias.after(ficha); }
  else if (ficha.parentElement !== hoja) hoja.append(ficha);
}
CELULAR_AGENDAR.addEventListener("change", colocarFichaAgendar);

function pintarFicha() {
  const caja = $("#a-ficha");
  if (!caja) return;
  let h = "";
  if (A.sel) {
    const m = A.sel;
    const telefonos = [m.telefono, m.telefono2].filter(Boolean).join(" y ");
    // "Ya vino" solo cuenta si hay servicios TERMINADOS (visitas > 0).
    const visitas = m.visitas > 0
      ? `${m.visitas} ${m.visitas === 1 ? "visita" : "visitas"}, la última el ${fechaTexto(m.ultima_visita)}`
      : "aún sin servicios terminados";
    h += `<div class="ficha-ag-cabeza">${iconoEspecie(m.especie, 30)}<div>
        <h2 class="ficha-ag-nombre">${esc(m.mascota)}</h2>
        <p class="ficha-ag-estado">${m.visitas > 0 ? `${icono("check", { tam: 16 })} Ya vino antes` : "Primera vez"}</p></div></div>`;
    const edadHoy = textoEdad(m.fecha_nacimiento);
    h += `<p class="ficha-ag-frase">${esc(m.raza ?? "Sin raza")}${edadHoy ? `, ${esc(edadHoy)}${esBebe(m.fecha_nacimiento) ? ' <span class="etiqueta-bebe">Bebé</span>' : ""}` : ""}, ${esc(visitas)}.${m.activo ? "" : " El cliente estaba inactivo y se reactivará al agendar."}${htmlEtiquetaCumple(m.fecha_nacimiento)}</p>
      <p class="ficha-ag-frase">De ${esc(m.cliente)}, ${esc(telefonos)}.</p>`;
    if (m.descripcion_corte || A.guia) {
      h += `<p class="ficha-ag-frase">${m.descripcion_corte ? `Corte: ${esc(m.descripcion_corte)}.` : ""}${
        A.guia ? ` Última guía #${esc(String(A.guia.guia).replace(/^#/, ""))}, el ${esc(fechaTexto(A.guia.fecha))}.` : ""}</p>`;
    }
    const ultima = A.historial.find((f) => f.mascota_id === m.mascota_id);
    if (ultima && ultima.medicado) h += `<p class="alerta-medicado">${icono("alerta", { tam: 18 })} La última vez fue con baño medicado.</p>`;
  } else {
    h += `<div class="ficha-ag-cabeza"><div><h2 class="ficha-ag-nombre">Mascota nueva</h2>
      <p class="ficha-ag-frase">Se guardan solos el dueño y la mascota al agendar.</p></div></div>`;
  }

  const p = A.precio;
  if (p && p.valor !== null && p.valor !== undefined) {
    const recargo = recargoActual();
    const edad = textoEdad(nacimientoCita(), $("#a-dia") ? $("#a-dia").value || hoyISO() : hoyISO());
    h += `<div class="bloque-precio"><div class="suave">${p.origen === "bebe" ? `Precio de baño bebé (tiene ${esc(edad)})`
      : p.origen === "mascota" ? "Precio habitual de esta mascota" : "Precio sugerido por su raza"}</div>
      <div class="precio">${dinero(p.valor)}</div>`;
    if (recargo) h += `<div class="suave">Con baño medicado (${dinero(recargo)} más) queda en <strong>${dinero(p.valor + recargo)}</strong>.</div>`;
    if (p.bebe && p.origen !== "bebe") h += `<div class="suave">Es bebé (${esc(edad)}), pero su raza no tiene precio Bebé en Catálogos: se sugiere el normal.</div>`;
    if (p.origen === "mascota" && p.deRaza !== null && p.deRaza !== p.valor)
      h += `<div class="suave">La raza cuesta ${dinero(p.deRaza)}, pero a esta mascota le cobras ${dinero(p.valor)}.</div>`;
    h += `<div class="suave">Puedes cambiarlo antes de agendar.</div></div>`;
  } else {
    h += `<p class="suave">Sin precio sugerido: elige una raza con precio (Catálogos) o escríbelo tú.</p>`;
  }

  if (A.sel) h += htmlHistorialAgendar();
  caja.innerHTML = h;
}
/* ---------- Historial de servicios terminados (columna derecha) ---------- */
const HIST_INICIAL = 5;

function htmlHistorialAgendar() {
  const filas = A.historial;
  const visibles = A.verTodo ? filas : filas.slice(0, HIST_INICIAL);
  const total = filas.reduce((suma, f) => suma + (Number(f.precio_cobrado) || 0), 0);
  let h = `<div class="hist-agendar"><div class="hist-cabecera"><h3>Servicios terminados</h3>
    <label class="casilla pequena"><input type="checkbox" id="a-hist-todas"${A.histTodas ? " checked" : ""}>
      Incluir las demás mascotas de ${esc(A.sel.cliente)}</label></div>`;
  if (!filas.length) return h + '<p class="suave">Todavía no tiene servicios terminados.</p></div>';
  h += `<ul class="hist-lista">${visibles.map((f) => `<li>
      <span class="hist-fecha">${esc(fechaTexto(f.fecha))}${f.hora ? `, ${esc(f.hora)}` : ""}</span>
      <span class="hist-detalle">${A.histTodas ? `<strong>${esc(f.mascota ?? "")}</strong>, ` : ""}${esc(f.servicio ?? "")}${f.medicado ? ' <span class="nota-cita medicado">Medicado</span>' : ""}</span>
      <span class="hist-valor">${dinero(f.precio_cobrado)}</span></li>`).join("")}</ul>`;
  if (filas.length > HIST_INICIAL) {
    h += `<button type="button" class="enlace pequeno" data-hist-mas>${A.verTodo ? "Ver menos" : `Ver más (${filas.length - HIST_INICIAL} más)`}</button>`;
  }
  return h + `<p class="hist-total">${filas.length} ${filas.length === 1 ? "servicio" : "servicios"}, en total ${dinero(total)}.</p></div>`;
}

// Trae los servicios terminados (de la mascota o de todas las del dueño) con su hora.
async function cargarHistorialAgendar() {
  const sel = A.sel;
  if (!sel) return;
  const filas = await traerTodo(() => {
    const consulta = db.from("historial").select("*").order("fecha", { ascending: false }).order("id");
    return A.histTodas ? consulta.eq("cliente_id", sel.cliente_id) : consulta.eq("mascota_id", sel.mascota_id);
  });
  // La hora sale de la cita de la que nació cada servicio.
  try {
    const ids = filas.map((f) => f.id);
    if (ids.length) {
      // De a 200 ids por consulta para no pasar el largo máximo de la dirección.
      const enLotes = async (lista, crear) => {
        const todo = [];
        for (let i = 0; i < lista.length; i += 200) todo.push(...await q(crear(lista.slice(i, i + 200))));
        return todo;
      };
      const servicios = await enLotes(ids, (lote) => db.from("servicios").select("id,cita_id").in("id", lote));
      const idsCita = servicios.map((x) => x.cita_id).filter(Boolean);
      const citas = await enLotes(idsCita, (lote) => db.from("citas").select("id,fecha_hora").in("id", lote));
      const horaCita = new Map(citas.map((c) => [c.id, c.fecha_hora]));
      const horaServicio = new Map(servicios.map((x) => [x.id, horaCita.get(x.cita_id)]));
      filas.forEach((f) => {
        const fh = horaServicio.get(f.id);
        f.hora = fh ? horaTexto(fh) : "";
        f.orden = (f.fecha ?? "") + (fh ? horaDe(fh) : "");
      });
      filas.sort((a, b) => comparar(b.orden, a.orden));
    }
  } catch (error) { /* sin hora: se muestra solo la fecha */ }
  if (A.sel !== sel) return; // cambiaste de mascota mientras cargaba
  A.historial = filas;
}

/* ---------- Precio ---------- */
let tokenPrecio = 0;
async function actualizarPrecio() {
  const token = ++tokenPrecio;
  const tipoId = Number($("#a-servicio").value);
  const tipo = A.tipos.find((t) => t.id === tipoId);
  const razaElegida = A.razas.find((r) => r.id === Number($("#a-raza").value));
  const bebe = esBebeCita();
  const deRaza = precioRaza(razaElegida, tipo && tipo.nombre);
  // Bebé + Baño + la raza tiene precio Bebé: ese manda (el habitual de la mascota es de adulto)
  const deBebe = bebe && tipo && tipo.nombre === "Baño" && razaElegida && razaElegida.precio_bano_bebe != null ? Number(razaElegida.precio_bano_bebe) : null;
  let valor = null, origen = null;
  let recargoRaza = null; // el recargo se propone solo si la mascota ya tuvo baño medicado

  if (A.sel) {
    try {
      // Precio de ESTA sede: cada sede tiene sus propios precios.
      const filas = await q(conSede(db.from("precios_sugeridos").select("precio_sugerido,origen,recargo_medicado")
        .eq("mascota_id", A.sel.mascota_id).eq("tipo_id", tipoId)));
      if (filas[0]) {
        valor = filas[0].precio_sugerido;
        origen = filas[0].origen;
        if (filas[0].recargo_medicado !== null) recargoRaza = filas[0].recargo_medicado;
      }
    } catch (error) { /* si falla, se usa el precio de la raza */ }
  }
  if (token !== tokenPrecio || !$("#a-precio")) return; // llegó una respuesta vieja
  if (valor === null && deRaza !== null) { valor = deRaza; origen = "raza"; }
  if (deBebe !== null) { valor = deBebe; origen = "bebe"; }
  A.precio = { valor, origen, deRaza, bebe: bebe && tipo && tipo.nombre === "Baño" };
  A.recargoRaza = recargoRaza;

  if (necesitaBano() && $("#a-medicado").checked && !A.recargoEditado) $("#a-recargo").value = recargoRaza ?? "";
  if (!A.precioEditado) {
    const recargo = recargoActual();
    $("#a-precio").value = valor === null ? "" : valor + recargo;
    A.med.fijar(recargo);
  }
  pintarFicha();
}

/* ---------- Elegir una mascota existente ---------- */
async function elegir(m) {
  A.sel = m;
  reiniciarPrecio();
  A.historial = [];
  A.verTodo = false;
  A.histTodas = false;
  A.guia = null;
  $("#a-mascota").value = m.mascota;
  $("#a-telefono").value = m.telefono ?? "";
  $("#a-telefono2").value = m.telefono2 ?? "";
  $("#a-dueno").value = m.cliente;
  $("#a-especie").value = m.especie;
  llenarRazas(m.raza_id);
  if ($("#a-nacimiento")) fijarFecha($("#a-nacimiento"), m.fecha_nacimiento || "");
  $("#a-sugerencias").innerHTML = "";
  try {
    const [, guia] = await Promise.all([
      cargarHistorialAgendar(),
      q(db.from("ultima_guia").select("guia,fecha").eq("mascota_id", m.mascota_id)),
    ]);
    A.guia = guia[0] ?? null;
  } catch (error) { aviso(mensajeError(error), true); }
  await actualizarPrecio();
}

function quitarSeleccion() {
  if (!A.sel) return;
  A.sel = null;
  A.historial = [];
  A.guia = null;
  if ($("#a-nacimiento")) fijarFecha($("#a-nacimiento"), "");
  reiniciarPrecio();
  actualizarPrecio();
}

async function buscarCoincidencias(termino) {
  const caja = $("#a-sugerencias");
  if (!caja) return;
  const t = terminoSeguro(termino);
  if (t.length < 2) { caja.innerHTML = ""; return; }
  try {
    const filas = await q(db.from("mascotas_resumen").select("*")
      .or(filtroBusqueda(t)).order("mascota").limit(6));
    if (!$("#a-sugerencias")) return;
    A.coincidencias = filas;
    caja.innerHTML = filas.map((m, i) => `<button type="button" role="option" data-i="${i}">
      <strong>${esc(m.mascota)}</strong> · ${esc(m.raza ?? m.especie)} — ${esc(m.cliente)} · ${esc([m.telefono, m.telefono2].filter(Boolean).join(" / "))}
      <span class="suave">· ${plural(m.visitas)}</span></button>`).join("");
    $$("button", caja).forEach((b) => b.addEventListener("click", () => elegir(A.coincidencias[Number(b.dataset.i)])));

    // Si el nombre y un teléfono coinciden exactamente con una mascota, se elige sola.
    const nombre = $("#a-mascota").value.trim().toLowerCase();
    const tel = limpiarTelefono($("#a-telefono").value);
    const exacta = tel && filas.find((m) => m.mascota.toLowerCase() === nombre &&
      [limpiarTelefono(m.telefono), limpiarTelefono(m.telefono2)].includes(tel));
    if (exacta && (!A.sel || A.sel.mascota_id !== exacta.mascota_id)) await elegir(exacta);
  } catch (error) { /* la búsqueda es una ayuda: si falla no se interrumpe */ }
}
const plural = (n) => (n === 1 ? "1 visita" : `${n} visitas`);
const buscarConPausa = debounce(buscarCoincidencias, 300);

/* ---------- Guardar ---------- */
async function enviarAgendar(evento) {
  evento.preventDefault();
  const error = $("#a-error");
  error.textContent = "";
  const boton = $("button[type=submit]", evento.target);
  const dia = $("#a-dia").value, hora = $("#a-hora").value;
  const medicado = necesitaBano() && $("#a-medicado").checked;
  const datos = {
    p_cliente_nombre: $("#a-dueno").value.trim(),
    p_telefono: limpiarTelefono($("#a-telefono").value),
    p_mascota_nombre: $("#a-mascota").value.trim(),
    p_especie: $("#a-especie").value,
    p_raza_id: $("#a-raza").value ? Number($("#a-raza").value) : null,
    p_tipo_id: Number($("#a-servicio").value),
    p_fecha_hora: dia && hora ? bogotaAISO(`${dia}T${hora}`) : null,
    p_precio: $("#a-precio").value === "" ? null : Number($("#a-precio").value),
    p_motivo: $("#a-motivo").value.trim() || null,
    p_telefono2: limpiarTelefono($("#a-telefono2").value) || null,
    p_medicado: medicado,
    p_recargo: medicado && $("#a-recargo").value !== "" ? Number($("#a-recargo").value) : null,
  };
  if (estado.conSedes && estado.sede) datos.p_sede_id = estado.sede.id;
  if (nacimientoCita() > hoyISO()) { error.textContent = "La fecha de nacimiento no puede ser futura."; return; }
  if (!datos.p_cliente_nombre || !datos.p_telefono || !datos.p_mascota_nombre || !datos.p_fecha_hora) {
    error.textContent = "Faltan datos obligatorios (los marcados con *).";
    return;
  }
  boton.disabled = true;
  boton.textContent = "Agendando…";
  try {
    const filas = await q(db.rpc("registrar_cita", datos));
    const r = filas[0];
    let razaFallo = false;
    // Fecha de nacimiento: se guarda si es nueva o si cambió
    const nacimiento = nacimientoCita();
    if ($("#a-nacimiento") && nacimiento !== ((A.sel && A.sel.fecha_nacimiento) || "") && r.o_mascota_id) {
      try {
        const guardadas = await q(db.from("mascotas").update({ fecha_nacimiento: nacimiento || null }).eq("id", r.o_mascota_id).select("id"));
        razaFallo = razaFallo || !guardadas.length;
      } catch (e) { razaFallo = true; }
    }
    if (A.sel && !A.sel.raza_id && datos.p_raza_id) {
      try {
        const guardadas = await q(db.from("mascotas").update({ raza_id: datos.p_raza_id }).eq("id", A.sel.mascota_id).select("id"));
        razaFallo = !guardadas.length;
      } catch (e) { razaFallo = true; }
    }
    const nuevos = [r.o_cliente_nuevo ? "cliente nuevo" : null, r.o_mascota_nueva ? "mascota nueva" : null].filter(Boolean);
    if (razaFallo) aviso("La cita quedó agendada, pero no se pudo guardar la raza o la fecha de nacimiento de la mascota.", true);
    else aviso("Cita agendada" + (nuevos.length ? " · se guardó: " + nuevos.join(" y ") : ""));
    montarPantalla("agendar");
  } catch (fallo) {
    error.textContent = mensajeError(fallo);
    boton.disabled = false;
    boton.textContent = "Agendar cita";
  }
}

PANTALLAS.agendar = {
  html: () => `<h1>Agendar cita${estado.conSedes && estado.sede && estado.sedes.length > 1 ? ` <span class="titulo-sede">en ${esc(estado.sede.nombre)}</span>` : ""}</h1>
    <p class="suave">Escribe el nombre o cualquiera de los dos teléfonos: si la mascota ya vino, se completan sus datos. Si es nueva, se guarda sola.</p>
    <div class="hoja-agendar">
      <form id="form-agendar" class="agendar-form" autocomplete="off">
        <div class="dos">
          <div><label for="a-mascota">Mascota *</label><input id="a-mascota" required></div>
          <div><label for="a-telefono">Teléfono del dueño *</label><input id="a-telefono" inputmode="tel" required></div>
        </div>
        <div id="a-sugerencias" class="sugerencias" role="listbox" aria-label="Coincidencias"></div>
        <div class="dos">
          <div><label for="a-dueno">Nombre del dueño *</label><input id="a-dueno" required></div>
          <div><label for="a-telefono2">Segundo teléfono (opcional)</label><input id="a-telefono2" inputmode="tel"></div>
          <div><label for="a-especie">Especie *</label>
            <select id="a-especie"><option value="perro">Perro</option><option value="gato">Gato</option></select></div>
          <div><label for="a-raza">Raza</label><select id="a-raza"></select></div>
          <div><label for="a-servicio">Servicio *</label><select id="a-servicio"></select></div>
          <div><label for="a-precio">Precio acordado</label><input id="a-precio" type="number" min="0" step="any"></div>
        </div>
        ${htmlMedicado("a")}
        <div class="fecha-bloque">
          <label>¿Cuándo? *</label>
          <div class="filtros">
            <button type="button" class="chip" data-dia="0">Hoy</button>
            <button type="button" class="chip" data-dia="1">Mañana</button>
            <button type="button" class="chip" data-dia="2">Pasado mañana</button>
          </div>
          <div class="dos">
            <div><label for="a-dia">Día</label><input id="a-dia" type="date" required></div>
            <div><label for="a-hora">Hora</label><select id="a-hora">${opcionesHora("10:00")}</select></div>
          </div>
          <p id="a-dia-texto" class="dia-texto"></p>
          <p id="a-ocupadas" class="suave"></p>
        </div>
        <label for="a-motivo">Motivo (opcional)</label>
        <input id="a-motivo" maxlength="200">
        ${bebeDisponible() ? `<div class="campo-nacimiento"><label for="a-nacimiento">Fecha de nacimiento (opcional)</label>
          <input id="a-nacimiento" type="date" max="${hoyISO()}" data-vacio="Sin fecha"></div>` : ""}
        <p id="a-error" class="error" role="alert"></p>
        <button class="btn grande" type="submit">Agendar cita</button>
      </form>
      <aside id="a-ficha" class="ficha ficha-agendar" aria-live="polite"></aside>
    </div>`,

  despues: async () => {
    A = { razas: [], tipos: [], sel: null, historial: [], verTodo: false, histTodas: false, guia: null, precio: null, recargoRaza: null,
          precioEditado: false, recargoEditado: false, coincidencias: [], med: { fijar() {} } };
    try {
      [A.razas, A.tipos] = await Promise.all([
        // Razas con los precios de la sede en la que estás
        q(estado.conSedes && estado.sede
          ? db.from("razas_sede").select("*").eq("sede_id", estado.sede.id).order("nombre")
          : db.from("razas").select("*").order("nombre")),
        q(db.from("tipos_servicio").select("id,nombre").order("id")),
      ]);
    } catch (error) {
      mostrarError($("#a-ficha"), error);
      return;
    }
    colocarFichaAgendar();
    $("#a-servicio").innerHTML = A.tipos.map((t) => `<option value="${t.id}">${esc(t.nombre)}</option>`).join("");
    const bano = A.tipos.find((t) => t.nombre === "Baño");
    if (bano) $("#a-servicio").value = bano.id; // predeterminado: Baño, para perros y gatos
    fijarFecha($("#a-dia"), sumarDias(hoyISO(), 1));
    llenarRazas();
    ajustarBloqueMedicado();
    pintarDia();
    pintarFicha();

    for (const id of ["#a-mascota", "#a-telefono"]) {
      $(id).addEventListener("input", (evento) => {
        quitarSeleccion();
        buscarConPausa(evento.target.value);
      });
    }
    $("#a-telefono2").addEventListener("input", (evento) => { if (!A.sel) buscarConPausa(evento.target.value); });
    $("#a-especie").addEventListener("change", () => { llenarRazas(); reiniciarPrecio(); actualizarPrecio(); });
    $("#a-raza").addEventListener("change", () => { reiniciarPrecio(); actualizarPrecio(); });
    $("#a-servicio").addEventListener("change", () => { ajustarBloqueMedicado(); reiniciarPrecio(); actualizarPrecio(); });
    $("#a-precio").addEventListener("input", () => { A.precioEditado = true; A.med.fijar(recargoActual()); });

    // Baño medicado: al marcarlo se propone el recargo de la raza.
    $("#a-medicado").addEventListener("change", () => {
      const recargo = $("#a-recargo");
      if ($("#a-medicado").checked && recargo.value === "" && A.recargoRaza != null) recargo.value = A.recargoRaza;
    });
    $("#a-recargo").addEventListener("input", () => { A.recargoEditado = true; });
    A.med = conectarMedicado("a", "#a-precio", pintarFicha);

    // Día y hora
    $$("[data-dia]").forEach((b) => b.addEventListener("click", () => {
      fijarFecha($("#a-dia"), sumarDias(hoyISO(), Number(b.dataset.dia)));
      pintarDia();
    }));
    $("#a-dia").addEventListener("change", () => { pintarDia(); if (bebeDisponible()) actualizarPrecio(); });
    if ($("#a-nacimiento")) $("#a-nacimiento").addEventListener("change", () => { reiniciarPrecio(); actualizarPrecio(); });

    $("#form-agendar").addEventListener("submit", enviarAgendar);

    // Historial de la derecha: "Ver más" y "Incluir las demás mascotas".
    $("#a-ficha").addEventListener("click", (evento) => {
      if (!evento.target.closest("[data-hist-mas]")) return;
      A.verTodo = !A.verTodo;
      pintarFicha();
    });
    $("#a-ficha").addEventListener("change", async (evento) => {
      if (evento.target.id !== "a-hist-todas") return;
      A.histTodas = evento.target.checked;
      A.verTodo = false;
      try { await cargarHistorialAgendar(); } catch (error) { aviso(mensajeError(error), true); }
      pintarFicha();
    });

    // Si vienes desde "A quién buscar hoy", se rellena sola la mascota.
    const previo = estado.agendarPrefill;
    estado.agendarPrefill = null;
    if (previo && previo.dia) {
      // Viene de la Agenda: "+ Agendar para este día"
      fijarFecha($("#a-dia"), previo.dia);
      pintarDia();
      await actualizarPrecio();
    } else if (previo) {
      $("#a-mascota").value = previo.mascota;
      $("#a-telefono").value = previo.telefono ?? "";
      await buscarCoincidencias(previo.telefono || previo.mascota);
    } else {
      await actualizarPrecio();
    }
    $("#a-mascota").focus();
  },
};