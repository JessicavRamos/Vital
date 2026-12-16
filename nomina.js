"use strict";

/* =====================================================================
   NÓMINA Y TURNOS (NOM-01 a NOM-16)
   - Marcar llegada y salida: cualquier persona con sesión, arriba en la barra (NOM-01, NOM-02, NOM-14).
   - Pantalla Nómina (solo administrador): liquidación de la quincena, calendario,
     marcaciones con correcciones, historial de pagos y turnos con sus valores.
   - El colaborador nunca recibe datos de nómina: solo sus horas de hoy (NOM-13).
   - Todo lo que cambia plata lo calcula y guarda la base (sql-v20-nomina.sql).
   ===================================================================== */

const MEDIOS_PAGO = { efectivo: "Efectivo", transferencia: "Transferencia", nequi: "Nequi", daviplata: "Daviplata", otro: "Otro" };
const CLASES_TURNO = { manana: "Mañana", tarde: "Tarde", doble: "Doble", otro: "Otro horario" };
const VISTAS_NOMINA = { liquidacion: "Liquidación", calendario: "Calendario", marcaciones: "Marcaciones", historial: "Historial", turnos: "Turnos y valores" };
let N = null; // estado de la pantalla

/* ---------- Quincenas: del 1 al 15 se paga el 15; del 16 al fin de mes, el 1 del mes siguiente ---------- */
const finDeMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const dosDigitos = (n) => String(n).padStart(2, "0");
function quincenaDe(fechaISO) {
  const [a, m, d] = fechaISO.split("-").map(Number);
  const mes = `${a}-${dosDigitos(m)}`;
  if (d <= 15) return { inicio: `${mes}-01`, fin: `${mes}-15`, pago: `${mes}-15` };
  const siguiente = m === 12 ? `${a + 1}-01` : `${a}-${dosDigitos(m + 1)}`;
  return { inicio: `${mes}-16`, fin: `${mes}-${finDeMes(a, m)}`, pago: `${siguiente}-01` };
}
const quincenaAnterior = (qz) => quincenaDe(sumarDias(qz.inicio, -1));
function ultimasQuincenas(cuantas = 8) {
  const lista = [quincenaDe(hoyISO())];
  while (lista.length < cuantas) lista.push(quincenaAnterior(lista[lista.length - 1]));
  return lista;
}
function textoQuincena(qz) {
  const [a, m] = qz.inicio.split("-").map(Number);
  return `${Number(qz.inicio.slice(8))} al ${Number(qz.fin.slice(8))} de ${NOMBRES_MES[m - 1]} de ${a}`;
}
// Nombre corto de la quincena: Q1 = del 1 al 15; Q2 = del 16 al fin de mes. Ej.: "Q1 diciembre 2026".
function nombreQuincena(qz) {
  const [a, m] = qz.inicio.split("-").map(Number);
  return `${qz.inicio.endsWith("-01") ? "Q1" : "Q2"} ${NOMBRES_MES[m - 1]} ${a}`;
}
// Fecha de un día en Nómina: "lunes 16 diciembre" (sin año ni "de")
const diaNomina = (f) => new Date(String(f).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" }).replace(",", "").replace(" de ", " ");
const primeraMayuscula = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
const esQuincenaActual = (qz) => qz.inicio === quincenaDe(hoyISO()).inicio;
const textoMes = (mesISO) => { const [a, m] = mesISO.split("-").map(Number); return `${NOMBRES_MES[m - 1]} de ${a}`; };
function ultimosMeses(cuantos = 12) {
  const [a, m] = hoyISO().split("-").map(Number);
  return Array.from({ length: cuantos }, (_, i) => {
    const total = a * 12 + (m - 1) - i;
    return `${Math.floor(total / 12)}-${dosDigitos((total % 12) + 1)}`;
  });
}
const signo = (v) => (Number(v) > 0 ? "+" : "−") + dinero(Math.abs(Number(v)));
// Menos de una hora: minutos exactos. Desde una hora: al cuarto de hora más cercano ("1 hora y media", "2 horas").
// La base usa la misma regla (duracion_texto, v26) en las alertas.
function minutosTexto(min) {
  min = Math.round(Number(min) || 0);
  if (min < 60) return `${min} ${min === 1 ? "minuto" : "minutos"}`;
  const cuartos = Math.round(min / 15), horas = Math.floor(cuartos / 4), resto = cuartos % 4;
  return `${horas} ${horas === 1 ? "hora" : "horas"}${["", " y 15", " y media", " y 45"][resto]}`;
}

/* =====================================================================
   MARCAR LLEGADA Y SALIDA (barra de arriba, para todos)
   ===================================================================== */
// El navegador pide permiso la primera vez. Si no se da (o tarda), se marca sin ubicación.
function pedirUbicacion() {
  return new Promise((resolver) => {
    if (!navigator.geolocation) return resolver(null);
    const corte = setTimeout(() => resolver(null), 8000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(corte); resolver({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }); },
      () => { clearTimeout(corte); resolver(null); },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 });
  });
}

const jornadaDisponible = () => moduloActivo("nomina") && !!estado.negocio && !estado.enPausa && !(estado.conSedes && !estado.sede);

// Se dibuja en cada lugar marcado con data-jornada: la barra de arriba y el perfil (si está abierto).
// Un solo botón: "Registrar llegada"; después "Registrar salida"; después, nada. Sin mostrar horas.
async function pintarJornada() {
  const cajas = () => $$("[data-jornada]");
  if (!cajas().length) return;
  if (!jornadaDisponible()) { cajas().forEach((c) => { c.innerHTML = ""; }); return; }
  let m;
  try { m = await q(db.rpc("mi_marcacion_hoy")); } catch (error) { cajas().forEach((c) => { c.innerHTML = ""; }); return; } // aún sin nómina en la base
  const tipo = !m || !m.llegada ? "llegada" : !m.salida ? "salida" : null;
  cajas().forEach((c) => {
    const enPerfil = !!c.closest(".perfil-jornada");
    c.innerHTML = tipo
      ? `<button type="button" class="btn chico${tipo === "salida" ? " alt" : ""}" data-marcar="${tipo}">${icono("reloj", { tam: 16 })} Registrar ${tipo}</button>`
      : enPerfil ? '<span class="suave">Ya registraste tu llegada y tu salida de hoy.</span>' : "";
    $$("[data-marcar]", c).forEach((b) => b.addEventListener("click", () => marcar(b.dataset.marcar)));
  });
}

async function marcar(tipo) {
  const esLlegada = tipo === "llegada";
  $$("[data-marcar]").forEach((b) => { b.disabled = true; b.textContent = "Registrando…"; }); // evita doble toque
  try {
    const ubicacion = await pedirUbicacion();
    const r = await q(esLlegada
      ? db.rpc("marcar_llegada", { p_sede_id: sedeActualId(), p_ubicacion: ubicacion })
      : db.rpc("marcar_salida", { p_ubicacion: ubicacion }));
    // La hora que guardó la base (no la del celular), en hora de Bogotá
    const cuando = (r && (esLlegada ? r.llegada : r.salida)) || new Date().toISOString();
    aviso(`Hora de ${esLlegada ? "llegada" : "salida"} registrada a las ${horaTexto(cuando)}`);
  } catch (error) {
    aviso(mensajeError(error), true);
  }
  pintarJornada();
}

/* =====================================================================
   AVISOS EN HOY PARA EL ADMINISTRADOR: días sin salida (NOM-06) y pagos (NOM-12)
   ===================================================================== */
async function avisosNominaHoy() {
  const caja = $("#h-nomina");
  if (!caja || !esAdmin() || !moduloActivo("nomina") || estado.enPausa) return;
  let alertas = [], porPagar = [];
  try {
    [alertas, porPagar] = await Promise.all([q(db.rpc("nomina_alertas")), q(db.rpc("nomina_por_pagar"))]);
  } catch (error) { return; } // aún sin nómina en la base
  if (!$("#h-nomina")) return;
  const sinSalida = alertas.filter((a) => a.tipo === "sin_salida");
  const incompletos = alertas.filter((a) => a.tipo === "incompleto");
  let html = "";
  if (porPagar.length) {
    const grupos = new Map();
    porPagar.forEach((p) => { const k = p.dia_pago; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(p); });
    html += [...grupos.entries()].map(([diaPago, filas]) => {
      const total = filas.reduce((s, f) => s + Number(f.total), 0);
      const cuando = diaPago === hoyISO() ? "Hoy es día de pago" : diaPago > hoyISO() ? "Mañana es día de pago" : `Quedó pendiente el pago del ${diaNomina(diaPago)}`;
      return `<div class="aviso-nomina" role="status">
        <p>${icono("campana", { tam: 18 })} <strong>${cuando}</strong> (${esc(nombreQuincena(quincenaDe(filas[0].periodo_inicio)))}, del ${Number(filas[0].periodo_inicio.slice(8))} al ${Number(quincenaDe(filas[0].periodo_inicio).fin.slice(8))}).
          ${filas.map((f) => `${esc(f.persona)} <strong>${dinero(f.total)}</strong>`).join(", ")}. Total ${dinero(total)}.</p>
        <a class="btn chico" href="#/nomina" data-quincena-nomina="${esc(filas[0].periodo_inicio)}">Ver liquidación</a></div>`;
    }).join("");
  }
  if (sinSalida.length || incompletos.length) {
    const revisar = [...sinSalida, ...incompletos];
    const titulo = [sinSalida.length ? (sinSalida.length === 1 ? "1 día sin salida" : `${sinSalida.length} días sin salida`) : "",
      incompletos.length ? (incompletos.length === 1 ? "1 turno incompleto" : `${incompletos.length} turnos incompletos`) : ""].filter(Boolean).join(" y ");
    html += `<div class="aviso-nomina alerta" role="status">
      <p>${icono("alerta", { tam: 18 })} <strong>${titulo}:</strong>
        ${revisar.slice(0, 4).map((a) => `${esc(a.persona)} (${diaNomina(a.fecha)})`).join(", ")}${revisar.length > 4 ? "…" : ""}. Revísalos en Nómina para poder pagar.</p>
      <a class="btn chico alt" href="#/nomina" data-vista-nomina="marcaciones">${sinSalida.length ? "Completar" : "Revisar"}</a></div>`;
  }
  caja.innerHTML = html;
  $$("[data-vista-nomina]", caja).forEach((a) => a.addEventListener("click", () => { estado.vistaNomina = a.dataset.vistaNomina; }));
  $$("[data-quincena-nomina]", caja).forEach((a) => a.addEventListener("click", () => { estado.quincenaNomina = a.dataset.quincenaNomina; }));
}

/* =====================================================================
   PANTALLA NÓMINA (solo administrador)
   ===================================================================== */
PANTALLAS.nomina = {
  html: () => `<h1>Nómina</h1>
    <p class="suave">Turnos de cada persona, pago de cada quincena (el 15 y el 1 de cada mes) y su historial.
      Es un pago por turnos: no incluye seguridad social ni prestaciones.</p>
    <div class="segmentado nomina-vistas" role="tablist" aria-label="Vista de nómina">${Object.entries(VISTAS_NOMINA).map(([clave, texto]) =>
      `<button type="button" role="tab" data-vista="${clave}">${esc(texto)}</button>`).join("")}</div>
    <div id="nm-alertas"></div>
    <div id="nm-vista" class="hoja-unica"><p class="suave">Cargando…</p></div>`,
  despues: async () => {
    // Siempre abre la quincena actual: del 1 al 15 es Q1; del 16 al fin de mes, Q2.
    // (desde el aviso "Ver liquidación" de Hoy se abre la quincena por pagar)
    N = { vista: estado.vistaNomina || "liquidacion", quincena: quincenaDe(estado.quincenaNomina || hoyISO()), personas: [], turnos: [] };
    estado.quincenaNomina = null;
    estado.vistaNomina = null;
    $$(".nomina-vistas [data-vista]").forEach((b) => b.addEventListener("click", () => { N.vista = b.dataset.vista; pintarVistaNomina(); }));
    try {
      [N.personas, N.turnos] = await Promise.all([
        q(db.rpc("personas_nomina")),
        q(db.from("turnos").select("id,sede_id,nombre,clase,hora_inicio,hora_fin,activo,orden").order("orden").order("id")),
      ]);
    } catch (error) {
      mostrarError($("#nm-vista"), error);
      return;
    }
    pintarAlertasNomina();
    pintarVistaNomina();
  },
};

function pintarVistaNomina() {
  $$(".nomina-vistas [data-vista]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.vista === N.vista)));
  const vistas = { liquidacion: vistaLiquidacion, calendario: vistaCalendario, marcaciones: vistaMarcaciones, historial: vistaHistorial, turnos: vistaTurnos };
  vistas[N.vista]();
}

async function pintarAlertasNomina() {
  const caja = $("#nm-alertas");
  if (!caja) return;
  try {
    const alertas = await q(db.rpc("nomina_alertas"));
    if (!$("#nm-alertas")) return;
    caja.innerHTML = alertas.length ? `<div class="aviso-nomina alerta" role="status"><div>
      <p>${icono("alerta", { tam: 18 })} <strong>Para revisar</strong></p>
      <ul class="lista-alertas">${alertas.map((a) => `<li>${primeraMayuscula(diaNomina(a.fecha))} · <strong>${esc(a.persona)}</strong>: ${esc(a.detalle)}
        <button type="button" class="enlace pequeno" data-corregir="${a.marcacion_id}">${a.tipo === "sin_salida" ? "Completar" : a.tipo === "incompleto" ? "Revisar" : "Ver"}</button></li>`).join("")}</ul></div></div>` : "";
    $$("[data-corregir]", caja).forEach((b) => b.addEventListener("click", () => abrirCorreccion(Number(b.dataset.corregir))));
  } catch (error) { caja.innerHTML = ""; }
}

// Selector de quincena (las últimas 8): "Q1 diciembre 2026 · del 1 al 15 · actual", y un botón para volver a la actual.
function htmlSelectorQuincena(id) {
  return `<div class="filtro-quincena"><label for="${id}">Quincena</label>
    <div class="quincena-fila"><select id="${id}">${ultimasQuincenas().map((qz) => `<option value="${qz.inicio}"${qz.inicio === N.quincena.inicio ? " selected" : ""}>
      ${esc(nombreQuincena(qz))} · del ${Number(qz.inicio.slice(8))} al ${Number(qz.fin.slice(8))}${esQuincenaActual(qz) ? " · actual" : ""}</option>`).join("")}</select>
    ${esQuincenaActual(N.quincena) ? "" : `<button type="button" class="btn alt chico" data-quincena-actual="${id}">Ir a la actual</button>`}</div></div>`;
}
function conectarSelectorQuincena(id, alCambiar) {
  $(`#${id}`).addEventListener("change", (e) => { N.quincena = quincenaDe(e.target.value); alCambiar(); });
  const actual = $(`[data-quincena-actual="${id}"]`);
  if (actual) actual.addEventListener("click", () => { N.quincena = quincenaDe(hoyISO()); alCambiar(); });
}

/* ---------- Liquidación (NOM-08, NOM-09, NOM-15, NOM-16) ---------- */
async function vistaLiquidacion() {
  const caja = $("#nm-vista");
  caja.innerHTML = `<div class="hoja-seccion">
      <div class="filtros-nomina">${htmlSelectorQuincena("nm-quincena")}</div>
      <p id="nm-resumen" class="resumen-frase"></p>
      <div id="nm-liquidacion"><p class="suave">Cargando…</p></div>
    </div>`;
  conectarSelectorQuincena("nm-quincena", vistaLiquidacion);
  try {
    const filas = await q(db.rpc("liquidacion_quincena", { p_fecha: N.quincena.inicio }));
    if (!$("#nm-liquidacion")) return;
    N.liquidacion = filas;
    const total = filas.reduce((s, f) => s + Number(f.pagada ? f.pago.total : f.liquidacion.total_sin_descuento), 0);
    const pagadas = filas.filter((f) => f.pagada).length;
    $("#nm-resumen").innerHTML = filas.length
      ? `${filas.length === 1 ? "1 persona" : `${filas.length} personas`} en esta quincena, por <strong>${dinero(total)}</strong>. `
        + (pagadas === filas.length ? "Ya está todo pagado." : `Falta pagarle a ${filas.length - pagadas === 1 ? "1 persona" : `${filas.length - pagadas} personas`}.`)
      : "";
    $("#nm-liquidacion").innerHTML = filas.length
      ? `<div class="liquidaciones">${filas.map(htmlLiquidacion).join("")}</div>`
      : '<p class="suave">Nadie ha marcado turnos en esta quincena.</p>';
    $$("[data-pagar]").forEach((b) => b.addEventListener("click", () => abrirPago(b.dataset.pagar)));
    $$("[data-ajuste]").forEach((b) => b.addEventListener("click", () => abrirAjuste(b.dataset.ajuste)));
    $$("[data-quitar-ajuste]").forEach((b) => b.addEventListener("click", () => quitarAjuste(Number(b.dataset.quitarAjuste))));
  } catch (error) {
    mostrarError($("#nm-liquidacion"), error);
  }
}

function htmlLiquidacion(f) {
  const l = f.liquidacion;
  const pagada = f.pagada;
  const turnos = l.turnos.length
    ? `<ul class="liq-lineas">${l.turnos.map((t) => `<li><span>${esc(t.sede)} · ${esc(t.turno)} × ${t.cantidad}
        <span class="suave">(${dinero(t.valor)} c/u)</span></span><span>${dinero(t.subtotal)}</span></li>`).join("")}</ul>`
    : '<p class="suave">Sin turnos completos.</p>';
  const ajustes = l.ajustes.length
    ? `<ul class="liq-lineas">${l.ajustes.map((a) => `<li><span>${esc(a.nota)} <span class="suave">· ${diaNomina(a.fecha)}</span>
        ${!pagada && !a.automatico ? `<button type="button" class="enlace pequeno" data-quitar-ajuste="${a.id}">Quitar</button>` : ""}</span>
        <span class="${Number(a.valor) < 0 ? "mal" : ""}">${signo(a.valor)}</span></li>`).join("")}</ul>` : "";
  // v27: cada parte con su valor ("llegó 25 minutos tarde ($1.000) · salió 1 hora y media antes ($8.400)")
  const partesDescuento = (d) => {
    const conValor = (v) => (v === undefined || v === null ? "" : ` (${dinero(v)})`);
    const tarde = d.tarde && (d.valor_tarde === undefined || Number(d.valor_tarde) > 0) ? ` · llegó ${minutosTexto(d.tarde)} tarde${conValor(d.valor_tarde)}` : "";
    const antes = d.temprano ? ` · salió ${minutosTexto(d.temprano)} antes${conValor(d.valor_temprano)}` : "";
    return tarde + antes;
  };
  const descuento = Number(l.descuento_sugerido) > 0
    ? `<details class="liq-descuento"><summary>Descuento sugerido (llegadas tarde y salidas antes): <strong>${dinero(l.descuento_sugerido)}</strong>
        ${pagada ? `<span class="suave">· ${Number(f.pago.descuento_aplicado) > 0 ? "se aplicó" : "no se aplicó"}</span>` : '<span class="suave">· tú decides si se aplica al pagar</span>'}</summary>
        <ul class="liq-lineas">${l.descuentos.map((d) => `<li><span>${primeraMayuscula(diaNomina(d.fecha))}${partesDescuento(d)}</span>
          <span>${dinero(d.valor)}</span></li>`).join("")}</ul></details>` : "";
  // Día por día (v26): cada día en un renglón (se lee bien en el celular):
  //   Martes 2 de diciembre  [Mañana]                      $38.000
  //   Entrada 8:00 a. m. · Salida 2:15 p. m. · 25 minutos tarde
  const ESTADO_DIA = { sin_salida: "Sin salida", incompleto: "Incompleto" };
  const hora = (f) => (f ? horaTexto(f) : "—");
  // Jornadas: Mañana o Tarde = 1; Doble = 2. Los días sin salida o incompletos no cuentan hasta corregirlos.
  const listaDias = Array.isArray(l.dias) ? l.dias : [];
  const jornadas = listaDias.filter((d) => d.estado === "ok").reduce((n, d) => n + (d.clase === "doble" ? 2 : 1), 0);
  const porRevisar = listaDias.filter((d) => d.estado !== "ok").length;
  const dias = Array.isArray(l.dias) && l.dias.length
    ? `<details class="liq-dias"><summary>Jornadas trabajadas (${jornadas})${porRevisar ? ` <span class="mal">· ${porRevisar} por revisar</span>` : ""}</summary>
        <ul class="dias-lista">${l.dias.map((d) => `<li class="dia-fila${d.estado === "ok" ? "" : " dia-revisar"}">
          <div class="dia-izq">
            <div class="dia-titulo"><span class="dia-fecha">${esc(primeraMayuscula(diaNomina(d.fecha)))}</span>
              ${d.turno ? `<span class="turno-pill ${esc(d.clase || "otro")}">${esc(d.turno)}</span>` : '<span class="suave">Sin turno</span>'}
              ${estado.conSedes && d.sede ? `<span class="suave">${esc(d.sede)}</span>` : ""}</div>
            <div class="dia-horas">Entrada ${esc(hora(d.llegada))} · Salida ${esc(hora(d.salida))}${d.tarde ? ` · <span class="mal">${esc(minutosTexto(d.tarde))} tarde</span>` : ""}${d.temprano ? ` · <span class="mal">salió ${esc(minutosTexto(d.temprano))} antes</span>` : ""}</div>
          </div>
          <div class="dia-valor">${d.estado === "ok" ? dinero(d.valor) : `<span class="mal">${esc(ESTADO_DIA[d.estado] || d.estado)}</span>`}</div>
        </li>`).join("")}</ul></details>` : "";
  const total = pagada ? f.pago.total : l.total_sin_descuento;
  return `<article class="liquidacion${pagada ? " pagada" : ""}" data-usuario="${esc(f.usuario_id)}">
    <header><h3>${esc(f.persona)}</h3>
      ${pagada ? `<span class="etiqueta ok">Pagada</span>` : [
        l.sin_salida ? `<span class="etiqueta atrasada">${l.sin_salida === 1 ? "1 día sin salida" : `${l.sin_salida} días sin salida`}</span>` : "",
        l.incompletos ? `<span class="etiqueta atrasada">${l.incompletos === 1 ? "1 turno incompleto" : `${l.incompletos} turnos incompletos`}</span>` : ""].join(" ")}</header>
    ${turnos}${dias}${ajustes}${descuento}
    <p class="liq-total"><span>${pagada ? "Pagado" : "Total a pagar"}</span><strong>${dinero(total)}</strong></p>
    ${!pagada && Number(l.descuento_sugerido) > 0
      ? `<p class="liq-con-descuento">Descontando llegadas tarde y salidas antes (${dinero(l.descuento_sugerido)}): <strong>${dinero(Number(total) - Number(l.descuento_sugerido))}</strong></p>` : ""}
    ${pagada
      ? `<p class="suave pequeno">Pagado el ${fechaHoraTexto(f.pago.pagado_en)} por ${esc(f.pago.pagado_por)} · ${esc(MEDIOS_PAGO[f.pago.medio] || f.pago.medio)}.
          Quedó congelado: si se corrige un turno, el ajuste pasa a la siguiente quincena.</p>`
      : `<div class="acciones-liq">
          <button type="button" class="btn alt chico" data-ajuste="${esc(f.usuario_id)}">${icono("mas", { tam: 16 })} Ajuste</button>
          <button type="button" class="btn chico" data-pagar="${esc(f.usuario_id)}"${l.sin_salida || l.incompletos ? ' disabled title="Completa los días sin salida y revisa los turnos incompletos antes de pagar"' : ""}>${icono("check", { tam: 16 })} Ya le pagamos</button>
        </div>`}
  </article>`;
}

function abrirPago(usuarioId) {
  const f = N.liquidacion.find((x) => x.usuario_id === usuarioId);
  const l = f.liquidacion;
  const sugerido = Number(l.descuento_sugerido);
  abrirDialogo(`<form id="form-pago">
    <h2>Pago de ${esc(f.persona)}</h2>
    <p class="suave">Quincena del ${esc(textoQuincena(N.quincena))}.</p>
    <label for="pg-medio">Medio de pago</label>
    <select id="pg-medio" required>${Object.entries(MEDIOS_PAGO).map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select>
    ${sugerido > 0 ? `<label class="casilla"><input type="checkbox" id="pg-descuento"> Aplicar el descuento sugerido (${dinero(sugerido)})</label>` : ""}
    <p class="liq-total"><span>Total a pagar</span><strong id="pg-total">${dinero(l.total_sin_descuento)}</strong></p>
    <p class="suave pequeno">Al confirmar, esta quincena queda congelada para ${esc(primerNombre(f.persona))}.</p>
    <p id="pg-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="pg-volver">Volver</button>
      <button type="submit" class="btn">Confirmar pago</button>
    </div></form>`);
  const casilla = $("#pg-descuento");
  if (casilla) casilla.addEventListener("change", () => {
    $("#pg-total").textContent = dinero(Number(l.total_sin_descuento) - (casilla.checked ? sugerido : 0));
  });
  $("#pg-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-pago").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const boton = evento.submitter; if (boton) boton.disabled = true;
    try {
      const r = await q(db.rpc("pagar_quincena", { p_usuario: usuarioId, p_fecha: N.quincena.inicio,
        p_medio: $("#pg-medio").value, p_aplicar_descuento: !!(casilla && casilla.checked) }));
      cerrarDialogo();
      aviso(`Pago de ${dinero(r.total)} guardado.`);
      vistaLiquidacion();
    } catch (error) {
      $("#pg-error").textContent = mensajeError(error);
      if (boton) boton.disabled = false;
    }
  });
}

function abrirAjuste(usuarioId) {
  const f = N.liquidacion.find((x) => x.usuario_id === usuarioId);
  abrirDialogo(`<form id="form-ajuste">
    <h2>Ajuste para ${esc(f.persona)}</h2>
    <p class="suave">Suma o resta un valor en la quincena del ${esc(textoQuincena(N.quincena))}. Queda en el historial con su nota.</p>
    <div class="dos">
      <div><label for="aj-tipo">Tipo</label>
        <select id="aj-tipo"><option value="1">Sumar</option><option value="-1">Restar</option></select></div>
      <div><label for="aj-valor">Valor</label><input id="aj-valor" type="number" min="1" step="1" inputmode="numeric" required></div>
    </div>
    <label for="aj-nota">Nota (obligatoria)</label>
    <input id="aj-nota" maxlength="300" required placeholder="Ej.: Bono de diciembre, préstamo, transporte">
    <p id="aj-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="aj-volver">Volver</button>
      <button type="submit" class="btn">Guardar ajuste</button>
    </div></form>`);
  $("#aj-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-ajuste").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const valor = Number($("#aj-valor").value) * Number($("#aj-tipo").value);
    const nota = $("#aj-nota").value.trim();
    if (nota.length < 3) { $("#aj-error").textContent = "Escribe una nota que explique el ajuste."; return; }
    // La fecha del ajuste decide la quincena: hoy si está dentro de ella; si no, su último día.
    const fecha = hoyISO() >= N.quincena.inicio && hoyISO() <= N.quincena.fin ? hoyISO() : N.quincena.fin;
    try {
      await q(db.rpc("agregar_ajuste", { p_usuario: usuarioId, p_fecha: fecha, p_valor: valor, p_nota: nota }));
      cerrarDialogo();
      aviso("Ajuste guardado.");
      vistaLiquidacion();
    } catch (error) {
      $("#aj-error").textContent = mensajeError(error);
    }
  });
}

async function quitarAjuste(id) {
  if (!(await confirmar({ titulo: "¿Quitar este ajuste?", boton: "Sí, quitar", peligro: true }))) return;
  try {
    await q(db.rpc("quitar_ajuste", { p_id: id }));
    aviso("Ajuste quitado.");
    vistaLiquidacion();
  } catch (error) {
    aviso(mensajeError(error), true);
  }
}

/* ---------- Calendario mensual (NOM-07) ---------- */
async function vistaCalendario() {
  const caja = $("#nm-vista");
  N.mes = N.mes || hoyISO().slice(0, 7);
  caja.innerHTML = `<div class="hoja-seccion">
    <div class="filtros-nomina">
      <div><label for="nm-mes">Mes</label><select id="nm-mes">${ultimosMeses().map((m) => `<option value="${m}"${m === N.mes ? " selected" : ""}>${esc(textoMes(m))}</option>`).join("")}</select></div>
      ${htmlFiltroSede("nm-cal-sede")}
      ${htmlFiltroPersona("nm-cal-persona")}
    </div>
    <div id="nm-calendario"><p class="suave">Cargando…</p></div></div>`;
  $("#nm-mes").addEventListener("change", (e) => { N.mes = e.target.value; vistaCalendario(); });
  ["nm-cal-sede", "nm-cal-persona"].forEach((id) => { const s = $(`#${id}`); if (s) s.addEventListener("change", (e) => { N[id] = e.target.value; vistaCalendario(); }); });
  const [a, m] = N.mes.split("-").map(Number);
  const desde = `${N.mes}-01`, hasta = `${N.mes}-${finDeMes(a, m)}`;
  try {
    const filas = await q(db.rpc("marcaciones_periodo", { p_desde: desde, p_hasta: hasta,
      p_sede: N["nm-cal-sede"] ? Number(N["nm-cal-sede"]) : null, p_usuario: N["nm-cal-persona"] || null }));
    if (!$("#nm-calendario")) return;
    const porDia = new Map();
    filas.forEach((x) => { if (!porDia.has(x.fecha)) porDia.set(x.fecha, []); porDia.get(x.fecha).push(x); });
    const primerDia = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // lunes = 0
    const celdas = [];
    for (let i = 0; i < primerDia; i++) celdas.push('<div class="cal-dia vacio" aria-hidden="true"></div>');
    for (let d = 1; d <= finDeMes(a, m); d++) {
      const fecha = `${N.mes}-${dosDigitos(d)}`;
      const del = porDia.get(fecha) || [];
      celdas.push(`<div class="cal-dia${fecha === hoyISO() ? " hoy" : ""}${del.length ? "" : " sin-turnos"}">
        <div class="cal-num"><span class="cal-semana">${esc(diaSemanaCorto(fecha))}</span> ${d}</div>
        ${del.map((x) => `<div class="cal-turno clase-${esc(x.clase || "otro")}" title="${esc(x.sede)}">
          <strong>${esc(x.turno || "Sin salida")}</strong> ${esc(primerNombre(x.persona))}</div>`).join("")}</div>`);
    }
    $("#nm-calendario").innerHTML = `<div class="cal-semana-nombres" aria-hidden="true">${DIAS_CORTOS.map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="cal-mes">${celdas.join("")}</div>
      <p class="suave pequeno">${filas.length === 1 ? "1 turno" : `${filas.length} turnos`} en ${esc(textoMes(N.mes))}.</p>`;
  } catch (error) {
    mostrarError($("#nm-calendario"), error);
  }
}

function htmlFiltroSede(id) {
  if (estado.sedes.length < 2) return "";
  return `<div><label for="${id}">Sede</label><select id="${id}"><option value="">Todas</option>
    ${estado.sedes.map((s) => `<option value="${s.id}"${String(s.id) === N[id] ? " selected" : ""}>${esc(s.nombre)}</option>`).join("")}</select></div>`;
}
function htmlFiltroPersona(id) {
  return `<div><label for="${id}">Persona</label><select id="${id}"><option value="">Todas</option>
    ${N.personas.map((p) => `<option value="${esc(p.id)}"${p.id === N[id] ? " selected" : ""}>${esc(p.persona)}</option>`).join("")}</select></div>`;
}

/* ---------- Marcaciones y correcciones (NOM-05, NOM-06, NOM-14) ---------- */
async function vistaMarcaciones() {
  const caja = $("#nm-vista");
  caja.innerHTML = `<div class="hoja-seccion">
    <div class="filtros-nomina">${htmlSelectorQuincena("nm-q-marc")}${htmlFiltroPersona("nm-marc-persona")}
      <div class="filtro-boton"><button type="button" class="btn alt" id="nm-agregar">${icono("mas", { tam: 16 })} Agregar día olvidado</button></div></div>
    <div id="nm-marcaciones"><p class="suave">Cargando…</p></div></div>`;
  conectarSelectorQuincena("nm-q-marc", vistaMarcaciones);
  $("#nm-marc-persona").addEventListener("change", (e) => { N["nm-marc-persona"] = e.target.value; vistaMarcaciones(); });
  $("#nm-agregar").addEventListener("click", abrirAgregarMarcacion);
  try {
    const filas = await q(db.rpc("marcaciones_periodo", { p_desde: N.quincena.inicio, p_hasta: N.quincena.fin,
      p_sede: null, p_usuario: N["nm-marc-persona"] || null }));
    if (!$("#nm-marcaciones")) return;
    N.marcaciones = filas;
    if (!filas.length) { $("#nm-marcaciones").innerHTML = '<p class="suave">No hay marcaciones en esta quincena.</p>'; return; }
    tablaInteractiva($("#nm-marcaciones"), {
      id: "marcaciones",
      filas,
      columnas: [
        { titulo: "Día", valor: (f) => f.fecha, filtro: "fecha" },
        { titulo: "Persona", valor: (f) => f.persona, filtro: "lista" },
        ...(estado.sedes.length > 1 ? [{ titulo: "Sede", valor: (f) => f.sede, filtro: "lista" }] : []),
        { titulo: "Llegada", valor: (f) => f.llegada },
        { titulo: "Salida", valor: (f) => f.salida ?? "" },
        { titulo: "Turno", valor: (f) => f.turno ?? "", filtro: "lista" },
        { titulo: "Tarde / antes", valor: (f) => f.minutos_tarde + f.minutos_temprano, clase: "num" },
        { titulo: "", valor: () => "", ordenable: false },
      ],
      fila: (f) => `<tr>
        <td>${fechaCorta(f.fecha)} <span class="suave">${esc(diaSemanaCorto(f.fecha))}</span></td>
        <td>${esc(f.persona)}</td>
        ${estado.sedes.length > 1 ? `<td>${esc(f.sede)}</td>` : ""}
        <td>${esc(horaTexto(f.llegada))}${htmlUbicacion(f.ubicacion_llegada)}</td>
        <td>${f.salida ? esc(horaTexto(f.salida)) + htmlUbicacion(f.ubicacion_salida) : '<span class="etiqueta atrasada">Sin salida</span>'}</td>
        <td>${esc(f.turno ?? "—")}${f.corregida ? ' <span class="etiqueta gris">Corregida</span>' : ""}${f.pagada ? ' <span class="etiqueta ok">Pagada</span>' : ""}</td>
        <td class="num">${f.minutos_tarde ? `${minutosTexto(f.minutos_tarde)} tarde` : ""}${f.minutos_tarde && f.minutos_temprano ? " · " : ""}${f.minutos_temprano ? `${minutosTexto(f.minutos_temprano)} antes` : ""}${!f.minutos_tarde && !f.minutos_temprano ? "—" : ""}</td>
        <td><button type="button" class="btn alt chico" data-corregir="${f.id}" aria-label="Corregir marcación de ${esc(f.persona)} del ${fechaCorta(f.fecha)}">${icono("editar", { tam: 15 })} Corregir</button></td></tr>`,
      alPintar: (tbody) => $$("[data-corregir]", tbody).forEach((b) => b.addEventListener("click", () => abrirCorreccion(Number(b.dataset.corregir)))),
    });
  } catch (error) {
    mostrarError($("#nm-marcaciones"), error);
  }
}

const htmlUbicacion = (u) => u && u.lat != null
  ? ` <a class="pequeno" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${encodeURIComponent(u.lat)},${encodeURIComponent(u.lng)}" title="Precisión: ${esc(u.precision)} m">Mapa</a>` : "";
const horaInput = (f) => (f ? new Date(f).toLocaleTimeString("en-GB", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" }) : "");
const opcionesTurnos = (sedeId, actual) => `<option value="">Automático (según las horas)</option>
  ${N.turnos.filter((t) => t.sede_id === sedeId && (t.activo || t.id === actual)).map((t) =>
    `<option value="${t.id}"${t.id === actual ? " selected" : ""}>${esc(t.nombre)} (${esc(t.hora_inicio.slice(0, 5))} a ${esc(t.hora_fin.slice(0, 5))})</option>`).join("")}`;

async function abrirCorreccion(id) {
  let m = (N.marcaciones || []).find((x) => x.id === id);
  try {
    if (!m) {
      const dia = (await q(db.from("marcaciones").select("fecha").eq("id", id).single())).fecha;
      m = (await q(db.rpc("marcaciones_periodo", { p_desde: dia, p_hasta: dia, p_sede: null, p_usuario: null }))).find((x) => x.id === id);
    }
  } catch (error) { aviso(mensajeError(error), true); return; }
  if (!m) return;
  let cambios = [];
  try {
    cambios = await q(db.from("marcaciones_cambios").select("cambiado_por,cambiado_en,motivo,antes,despues").eq("marcacion_id", id).order("cambiado_en", { ascending: false }));
  } catch (error) { /* sin historial */ }
  abrirDialogo(`<form id="form-correccion">
    <h2>Corregir: ${esc(m.persona)}</h2>
    <p class="suave">${esc(diaTexto(m.fecha))} · ${esc(m.sede)}${m.pagada ? ". Esta quincena ya se pagó: la diferencia pasa como ajuste a la siguiente." : "."}</p>
    <div class="dos">
      <div><label for="co-llegada">Llegada</label><input id="co-llegada" type="time" value="${horaInput(m.llegada)}" required></div>
      <div><label for="co-salida">Salida</label><input id="co-salida" type="time" value="${horaInput(m.salida)}"></div>
    </div>
    <label for="co-turno">Turno${m.turno ? ` <span class="suave">(ahora: ${esc(m.turno)})</span>` : ""}</label>
    <select id="co-turno">${opcionesTurnos(m.sede_id, null)}</select>
    <p class="suave pequeno">Con "Automático" el turno se vuelve a reconocer con las horas que escribas.</p>
    <label for="co-motivo">Motivo (obligatorio)</label>
    <input id="co-motivo" maxlength="300" required placeholder="Ej.: Olvidó marcar la salida">
    <p id="co-error" class="error" role="alert"></p>
    ${cambios.length ? `<details class="historial-cambios"><summary>Cambios anteriores (${cambios.length})</summary><ul>${cambios.map((c) =>
      `<li>${esc(fechaHoraTexto(c.cambiado_en))} · ${esc(c.cambiado_por)}: ${esc(c.motivo)}
        <span class="suave">(${c.antes ? `antes ${esc(textoFoto(c.antes))}` : "día agregado"} → ${esc(textoFoto(c.despues))})</span></li>`).join("")}</ul></details>` : ""}
    <div class="acciones">
      <button type="button" class="btn alt" id="co-volver">Volver</button>
      <button type="submit" class="btn">Guardar corrección</button>
    </div></form>`, "dialogo");
  $("#co-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-correccion").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const motivo = $("#co-motivo").value.trim();
    if (motivo.length < 3) { $("#co-error").textContent = "Escribe el motivo de la corrección."; return; }
    const salida = $("#co-salida").value;
    try {
      await q(db.rpc("corregir_marcacion", { p_id: id,
        p_llegada: bogotaAISO(`${m.fecha}T${$("#co-llegada").value}`),
        p_salida: salida ? bogotaAISO(`${m.fecha}T${salida}`) : null,
        p_turno_id: $("#co-turno").value ? Number($("#co-turno").value) : null, p_motivo: motivo }));
      cerrarDialogo();
      aviso(m.pagada ? "Corrección guardada. La diferencia quedó como ajuste en la siguiente quincena." : "Corrección guardada.");
      pintarAlertasNomina();
      pintarVistaNomina();
    } catch (error) {
      $("#co-error").textContent = mensajeError(error);
    }
  });
}
const textoFoto = (f) => `${f.llegada ? horaTexto(f.llegada) : "?"} a ${f.salida ? horaTexto(f.salida) : "sin salida"}${f.turno ? `, ${f.turno}` : ""}`;

function abrirAgregarMarcacion() {
  const sedes = estado.sedes.length ? estado.sedes : [{ id: sedeActualId(), nombre: nombreSede() }];
  abrirDialogo(`<form id="form-agregar-marc">
    <h2>Agregar día olvidado</h2>
    <p class="suave">Para cuando alguien trabajó pero no marcó ni la llegada.</p>
    <label for="am-persona">Persona</label>
    <select id="am-persona" required><option value="">Elige…</option>${N.personas.map((p) => `<option value="${esc(p.id)}">${esc(p.persona)}</option>`).join("")}</select>
    ${sedes.length > 1 ? `<label for="am-sede">Sede</label><select id="am-sede">${sedes.map((s) => `<option value="${s.id}"${s.id === sedeActualId() ? " selected" : ""}>${esc(s.nombre)}</option>`).join("")}</select>` : ""}
    <label for="am-dia">Día</label><input id="am-dia" type="date" max="${hoyISO()}" value="${hoyISO()}" required>
    <div class="dos">
      <div><label for="am-llegada">Llegada</label><input id="am-llegada" type="time" required></div>
      <div><label for="am-salida">Salida</label><input id="am-salida" type="time" required></div>
    </div>
    <label for="am-turno">Turno</label><select id="am-turno"></select>
    <label for="am-motivo">Motivo (obligatorio)</label><input id="am-motivo" maxlength="300" required placeholder="Ej.: No tenía celular ese día">
    <p id="am-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="am-volver">Volver</button>
      <button type="submit" class="btn">Agregar</button>
    </div></form>`);
  mejorarFecha($("#am-dia"));
  const sedeElegida = () => ($("#am-sede") ? Number($("#am-sede").value) : sedes[0].id);
  const pintarTurnos = () => { $("#am-turno").innerHTML = opcionesTurnos(sedeElegida(), null); };
  pintarTurnos();
  if ($("#am-sede")) $("#am-sede").addEventListener("change", pintarTurnos);
  $("#am-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-agregar-marc").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const dia = $("#am-dia").value, motivo = $("#am-motivo").value.trim();
    if (!$("#am-persona").value || !dia) { $("#am-error").textContent = "Elige la persona y el día."; return; }
    if (motivo.length < 3) { $("#am-error").textContent = "Escribe el motivo."; return; }
    try {
      await q(db.rpc("agregar_marcacion", { p_usuario: $("#am-persona").value, p_sede_id: sedeElegida(),
        p_llegada: bogotaAISO(`${dia}T${$("#am-llegada").value}`), p_salida: bogotaAISO(`${dia}T${$("#am-salida").value}`),
        p_turno_id: $("#am-turno").value ? Number($("#am-turno").value) : null, p_motivo: motivo }));
      cerrarDialogo();
      aviso("Día agregado.");
      N.quincena = quincenaDe(dia);
      vistaMarcaciones();
    } catch (error) {
      $("#am-error").textContent = mensajeError(error);
    }
  });
}

/* ---------- Historial de pagos (NOM-11) ---------- */
async function vistaHistorial() {
  const caja = $("#nm-vista");
  caja.innerHTML = `<div class="hoja-seccion">
    <div class="filtros-nomina">
      <div><label for="nm-h-mes">Mes</label><select id="nm-h-mes"><option value="">Todos</option>
        ${ultimosMeses().map((m) => `<option value="${m}"${m === N.hMes ? " selected" : ""}>${esc(textoMes(m))}</option>`).join("")}</select></div>
      ${htmlFiltroPersona("nm-h-persona")}
    </div>
    <div id="nm-historial"><p class="suave">Cargando…</p></div></div>`;
  $("#nm-h-mes").addEventListener("change", (e) => { N.hMes = e.target.value; vistaHistorial(); });
  $("#nm-h-persona").addEventListener("change", (e) => { N["nm-h-persona"] = e.target.value; vistaHistorial(); });
  try {
    const pagos = await q(db.rpc("historial_pagos", { p_mes: N.hMes ? `${N.hMes}-01` : null, p_usuario: N["nm-h-persona"] || null }));
    if (!$("#nm-historial")) return;
    if (!pagos.length) { $("#nm-historial").innerHTML = '<p class="suave">No hay pagos con esos filtros.</p>'; return; }
    const total = pagos.reduce((s, p) => s + Number(p.total), 0);
    $("#nm-historial").innerHTML = `<p class="resumen-frase">${pagos.length === 1 ? "1 pago" : `${pagos.length} pagos`} por <strong>${dinero(total)}</strong>.</p>
      <ul class="historial-pagos">${pagos.map((p) => `<li><details>
        <summary><span><strong>${esc(p.persona)}</strong> · quincena del ${esc(textoQuincena({ inicio: p.periodo_inicio, fin: p.periodo_fin }))}</span>
          <span class="hp-total">${dinero(p.total)}</span></summary>
        <div class="hp-detalle">
          <p class="suave pequeno">Pagado el ${esc(fechaHoraTexto(p.pagado_en))} por ${esc(p.pagado_por)} · ${esc(MEDIOS_PAGO[p.medio] || p.medio)}</p>
          <ul class="liq-lineas">${(p.detalle.turnos || []).map((t) => `<li><span>${esc(t.sede)} · ${esc(t.turno)} × ${t.cantidad} <span class="suave">(${dinero(t.valor)} c/u)</span></span><span>${dinero(t.subtotal)}</span></li>`).join("")}
            ${(p.detalle.ajustes || []).map((a) => `<li><span>${esc(a.nota)}</span><span>${signo(a.valor)}</span></li>`).join("")}
            ${Number(p.descuento_aplicado) > 0 ? `<li><span>Descuento por llegadas tarde y salidas antes</span><span class="mal">−${dinero(p.descuento_aplicado)}</span></li>` : ""}</ul>
        </div></details></li>`).join("")}</ul>`;
  } catch (error) {
    mostrarError($("#nm-historial"), error);
  }
}

/* ---------- Turnos, valores y reglas (NOM-03, NOM-04, NOM-10, NOM-15) ---------- */
async function vistaTurnos() {
  const caja = $("#nm-vista");
  caja.innerHTML = '<p class="suave">Cargando…</p>';
  let valores, config;
  try {
    [N.turnos, valores, config] = await Promise.all([
      q(db.from("turnos").select("id,sede_id,nombre,clase,hora_inicio,hora_fin,activo,orden").order("orden").order("id")),
      q(db.from("turnos_valores").select("id,turno_id,valor,desde,creado_por").order("desde", { ascending: false })),
      q(db.from("nomina_config").select("*").maybeSingle()),
    ]);
  } catch (error) { mostrarError(caja, error); return; }
  if (!$("#nm-vista")) return;
  N.valores = valores;
  const cfg = config || { corte_llegada: "11:30", corte_salida: "17:30", gracia_min: 10, bloque_min: 10, valor_bloque: 500, alerta_tarde_min: 60 };
  const sedes = estado.sedes.length ? estado.sedes : [{ id: sedeActualId(), nombre: nombreSede() }];
  const vigente = (turnoId) => valores.find((v) => v.turno_id === turnoId && v.desde <= hoyISO()) || valores.filter((v) => v.turno_id === turnoId).slice(-1)[0];
  caja.innerHTML = sedes.map((s) => `<section class="hoja-seccion">
      <h2>${esc(s.nombre)}</h2>
      <div class="tabla-scroll"><table class="tabla-turnos"><thead><tr><th>Turno</th><th>Horario</th><th>Se reconoce como</th><th class="num">Valor</th><th></th></tr></thead>
      <tbody>${N.turnos.filter((t) => t.sede_id === s.id).map((t) => {
        const v = vigente(t.id);
        const futuros = valores.filter((x) => x.turno_id === t.id && x.desde > hoyISO());
        return `<tr class="${t.activo ? "" : "inactivo"}">
          <td data-label="Turno"><strong>${esc(t.nombre)}</strong>${t.activo ? "" : ' <span class="etiqueta gris">Inactivo</span>'}</td>
          <td data-label="Horario">${esc(t.hora_inicio.slice(0, 5))} a ${esc(t.hora_fin.slice(0, 5))}</td>
          <td data-label="Se reconoce como">${esc(CLASES_TURNO[t.clase] || t.clase)}</td>
          <td data-label="Valor" class="num">${v ? `${dinero(v.valor)}<div class="suave pequeno">desde ${fechaCorta(v.desde)}</div>` : '<span class="mal">Sin valor</span>'}
            ${futuros.map((x) => `<div class="suave pequeno">${dinero(x.valor)} desde ${fechaCorta(x.desde)}</div>`).join("")}</td>
          <td><div class="acciones-fila">
            <button type="button" class="btn alt chico" data-valor="${t.id}">Nuevo valor</button>
            <button type="button" class="btn alt chico" data-editar-turno="${t.id}" aria-label="Editar ${esc(t.nombre)}">${icono("editar", { tam: 15 })}</button></div></td></tr>`;
      }).join("") || '<tr><td colspan="5" class="suave">Esta sede aún no tiene turnos.</td></tr>'}</tbody></table></div>
      <button type="button" class="btn alt chico" data-nuevo-turno="${s.id}">${icono("mas", { tam: 16 })} Agregar turno</button>
    </section>`).join("") + `<section class="hoja-seccion">
      <h2>Reglas de la empresa</h2>
      <form id="form-reglas" class="reglas-nomina">
        <p class="suave">Al marcar la salida, el turno se reconoce con estas horas de corte: si llegó antes del corte de llegada y salió
          desde el corte de salida, es Doble; si salió antes del corte de salida, es Mañana; si no, es Tarde.</p>
        <div class="dos">
          <div><label for="rg-corte-llegada">Corte de llegada</label><input id="rg-corte-llegada" type="time" value="${esc(cfg.corte_llegada.slice(0, 5))}" required></div>
          <div><label for="rg-corte-salida">Corte de salida</label><input id="rg-corte-salida" type="time" value="${esc(cfg.corte_salida.slice(0, 5))}" required></div>
        </div>
        <p class="suave">Descuento sugerido (tú decides si se aplica al pagar). <strong>Llegar tarde:</strong> pasados los minutos de gracia,
          se cobra el valor por cada bloque de minutos. <strong>Salir antes:</strong> sin gracia, se descuenta la parte del turno que no trabajó
          (ej.: sale 1 hora y media antes de un turno de 6 horas 45 → se descuenta esa parte del valor del turno).</p>
        <div class="dos">
          <div><label for="rg-gracia">Minutos de gracia (llegada)</label><input id="rg-gracia" type="number" min="0" max="120" value="${cfg.gracia_min}" required></div>
          <div><label for="rg-bloque">Cada cuántos minutos (llegada)</label><input id="rg-bloque" type="number" min="1" max="120" value="${cfg.bloque_min}" required></div>
          <div><label for="rg-valor">Valor por bloque (llegada)</label><input id="rg-valor" type="number" min="0" step="100" value="${Number(cfg.valor_bloque)}" required></div>
          <div><label for="rg-alerta">Alerta desde (minutos tarde)</label><input id="rg-alerta" type="number" min="1" max="600" value="${cfg.alerta_tarde_min}" required></div>
        </div>
        <p id="rg-error" class="error" role="alert"></p>
        <button type="submit" class="btn">Guardar reglas</button>
      </form></section>`;
  $$("[data-valor]", caja).forEach((b) => b.addEventListener("click", () => abrirNuevoValor(Number(b.dataset.valor))));
  $$("[data-editar-turno]", caja).forEach((b) => b.addEventListener("click", () => abrirTurno(N.turnos.find((t) => t.id === Number(b.dataset.editarTurno)))));
  $$("[data-nuevo-turno]", caja).forEach((b) => b.addEventListener("click", () => abrirTurno({ sede_id: Number(b.dataset.nuevoTurno) })));
  $("#form-reglas").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const datos = { corte_llegada: $("#rg-corte-llegada").value, corte_salida: $("#rg-corte-salida").value,
      gracia_min: Number($("#rg-gracia").value), bloque_min: Number($("#rg-bloque").value),
      valor_bloque: Number($("#rg-valor").value), alerta_tarde_min: Number($("#rg-alerta").value), actualizado_en: new Date().toISOString() };
    if (datos.corte_salida <= datos.corte_llegada) { $("#rg-error").textContent = "El corte de salida debe ser después del corte de llegada."; return; }
    try {
      await q(db.from("nomina_config").upsert({ negocio_id: estado.negocio.id, ...datos }, { onConflict: "negocio_id" }));
      aviso("Reglas guardadas. Aplican a las próximas salidas y correcciones.");
    } catch (error) {
      $("#rg-error").textContent = mensajeError(error);
    }
  });
}

function abrirNuevoValor(turnoId) {
  const t = N.turnos.find((x) => x.id === turnoId);
  abrirDialogo(`<form id="form-valor">
    <h2>Nuevo valor: ${esc(t.nombre)}</h2>
    <p class="suave">Aplica desde la fecha que elijas. Lo que ya se pagó no cambia.</p>
    <label for="vl-valor">Valor del turno</label><input id="vl-valor" type="number" min="0" step="100" inputmode="numeric" required>
    <label for="vl-desde">Desde</label><input id="vl-desde" type="date" value="${hoyISO()}" required>
    <p id="vl-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="vl-volver">Volver</button>
      <button type="submit" class="btn">Guardar valor</button>
    </div></form>`);
  mejorarFecha($("#vl-desde"));
  $("#vl-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-valor").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const desde = $("#vl-desde").value;
    try {
      await q(db.from("turnos_valores").upsert({ turno_id: turnoId, valor: Number($("#vl-valor").value), desde }, { onConflict: "turno_id,desde" }));
      cerrarDialogo();
      aviso(`Nuevo valor de ${t.nombre} desde el ${fechaCorta(desde)}.`);
      vistaTurnos();
    } catch (error) {
      $("#vl-error").textContent = mensajeError(error);
    }
  });
}

function abrirTurno(t) {
  const nuevo = !t.id;
  abrirDialogo(`<form id="form-turno">
    <h2>${nuevo ? "Nuevo turno" : `Editar ${esc(t.nombre)}`}</h2>
    <label for="tu-nombre">Nombre</label><input id="tu-nombre" maxlength="40" value="${esc(t.nombre || "")}" required>
    <div class="dos">
      <div><label for="tu-inicio">Empieza</label><input id="tu-inicio" type="time" value="${esc((t.hora_inicio || "").slice(0, 5))}" required></div>
      <div><label for="tu-fin">Termina</label><input id="tu-fin" type="time" value="${esc((t.hora_fin || "").slice(0, 5))}" required></div>
    </div>
    <label for="tu-clase">Se reconoce como</label>
    <select id="tu-clase">${Object.entries(CLASES_TURNO).map(([v, x]) => `<option value="${v}"${(t.clase || "otro") === v ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>
    <p class="suave pequeno">Mañana, Tarde y Doble usan las horas de corte de la empresa. "Otro horario" se reconoce por el horario más parecido.</p>
    ${nuevo ? `<label for="tu-valor">Valor</label><input id="tu-valor" type="number" min="0" step="100" inputmode="numeric" required>`
      : `<label class="casilla"><input type="checkbox" id="tu-activo"${t.activo ? " checked" : ""}> Activo (los inactivos no se reconocen al marcar)</label>`}
    <p id="tu-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="tu-volver">Volver</button>
      <button type="submit" class="btn">Guardar</button>
    </div></form>`);
  $("#tu-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-turno").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const datos = { nombre: $("#tu-nombre").value.trim(), hora_inicio: $("#tu-inicio").value, hora_fin: $("#tu-fin").value, clase: $("#tu-clase").value };
    if (datos.hora_fin <= datos.hora_inicio) { $("#tu-error").textContent = "La hora de fin debe ser después de la de inicio."; return; }
    try {
      if (nuevo) {
        const creado = await q(db.from("turnos").insert({ ...datos, sede_id: t.sede_id, orden: N.turnos.length + 1 }).select("id").single());
        await q(db.from("turnos_valores").insert({ turno_id: creado.id, valor: Number($("#tu-valor").value), desde: hoyISO() }));
      } else {
        const filas = await q(db.from("turnos").update({ ...datos, activo: $("#tu-activo").checked }).eq("id", t.id).select("id"));
        if (!filas.length) throw new Error("permission denied");
      }
      cerrarDialogo();
      aviso("Turno guardado.");
      vistaTurnos();
    } catch (error) {
      $("#tu-error").textContent = mensajeError(error);
    }
  });
}
