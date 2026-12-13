"use strict";

/* =====================================================================
   DALU Vital · NÚCLEO: utilidades, login, menú y navegación
   ===================================================================== */


// Nombre del producto. El nombre de cada negocio cliente viene de la base (tabla "negocios").
const NOMBRE_PRODUCTO = "DALU Vital";

/* ---------- Utilidades generales ---------- */
const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => Array.from(raiz.querySelectorAll(selector));

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// Siempre se escapa el texto que viene de la base antes de mostrarlo.
const esc = (texto) => String(texto ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);

/* ---------- Íconos (línea, mismo grosor en toda la app) ---------- */
// Se dibujan con el color del texto (currentColor). Para agregar uno: el contenido de un SVG de 24×24.
const ICONOS = {
  hoy: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  agendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M12 13v5M9.5 15.5h5"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M7.5 14h3M13.5 14h3M7.5 17.5h3"/>',
  clientes: '<circle cx="6.5" cy="10" r="1.8"/><circle cx="10" cy="6.3" r="1.8"/><circle cx="14" cy="6.3" r="1.8"/><circle cx="17.5" cy="10" r="1.8"/><path d="M8 17.2c0-2.8 1.8-4.7 4-4.7s4 1.9 4 4.7c0 1.4-1.1 2.3-2.4 2l-1.6-.4-1.6.4C9.1 19.5 8 18.6 8 17.2z"/>',
  reportes: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
  catalogos: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.4"/>',
  sedes: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  usuarios: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  suscripcion: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6.5 15h4"/>',
  negocios: '<path d="M4 21V5.5L12 3v18M12 8.5l8 2.5v10M3 21h18M7.5 8.5v.01M7.5 12v.01M7.5 15.5v.01M15.5 14v.01M15.5 17.5v.01"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  alerta: '<path d="M12 4 2.8 19.5h18.4L12 4z"/><path d="M12 10v4.5M12 17v.01"/>',
  descargar: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  lineas: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bajar: '<path d="m6 9 6 6 6-6"/>',
  tienda: '<path d="M4 10v10h16V10M3 10l1.5-5h15L21 10M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M10 20v-5h4v5"/>',
  no: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  pausa: '<path d="M9 5.5v13M15 5.5v13"/>',
  nomina: '<rect x="2.5" y="6" width="19" height="13" rx="3"/><path d="M2.5 10.5h19"/><circle cx="16.5" cy="14.8" r="1.4"/><path d="M6 3.5h10"/>',
  reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pastel: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M12 12V8.5"/><path d="M12 4.5c.9 1 .9 2.2 0 3-.9-.8-.9-2 0-3Z"/>',
  campana: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  whatsapp: '<path d="M4 20l1.3-3.9A8 8 0 1 1 12 20a8 8 0 0 1-4-1.1L4 20z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8c-.9-.4-1.6-1.1-2-2l.8-1-1-2L9 9.5z"/>',
  // Mascotas: perro y gato de frente (Hoy, y donde se quiera mostrar la especie)
  perro: '<path d="M6.5 8.6V14c0 4 2.4 6.8 5.5 6.8s5.5-2.8 5.5-6.8V8.6"/><path d="M6.5 14H4.6C3.2 14 2.2 13 2.2 11.6V9.4C2.2 5.6 6.4 3.2 12 3.2s9.8 2.4 9.8 6.2v2.2c0 1.4-1 2.4-2.4 2.4h-1.9"/><circle cx="9.4" cy="12.2" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.6" cy="12.2" r="1.25" fill="currentColor" stroke="none"/><ellipse cx="12" cy="16.4" rx="1.55" ry="1.05" fill="currentColor" stroke="none"/>',
  gato: '<path d="M4.2 4.4l4.4 3.7c1.1-.4 2.2-.6 3.4-.6s2.3.2 3.4.6l4.4-3.7v9.4c0 4.4-3.5 7.2-7.8 7.2s-7.8-2.8-7.8-7.2z"/><circle cx="9.4" cy="13.2" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.6" cy="13.2" r="1.25" fill="currentColor" stroke="none"/><ellipse cx="12" cy="16.6" rx="1.2" ry=".8" fill="currentColor" stroke="none"/>',
};
function icono(nombre, { tam = 20, clase = "ico", titulo = "" } = {}) {
  const dibujo = ICONOS[nombre];
  if (!dibujo) return "";
  const accesible = titulo ? `role="img" aria-label="${esc(titulo)}"` : 'aria-hidden="true"';
  return `<svg class="${clase}" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${accesible}>${dibujo}</svg>`;
}
// Perro o gato según la especie de la mascota. Si la vista aún no trae la especie, no muestra nada.
const iconoEspecie = (especie, tam = 20) =>
  especie === "perro" || especie === "gato" ? icono(especie, { tam, clase: "ico ico-especie", titulo: especie }) : "";

const dinero = (n) =>
  n === null || n === undefined || n === "" ? "—" : "$" + Number(n).toLocaleString("es-CO");

const limpiarTelefono = (t) => String(t ?? "").replace(/[^\d+]/g, "");
const terminoSeguro = (t) => String(t ?? "").replace(/[,()*%\\"]/g, " ").trim();

// Filtro para buscar por mascota, dueño o CUALQUIERA de los dos teléfonos.
function filtroBusqueda(termino) {
  const t = terminoSeguro(termino);
  const digitos = limpiarTelefono(t);
  const tel = digitos.length >= 3 ? digitos : t;
  return `mascota.ilike.*${t}*,cliente.ilike.*${t}*,telefono.ilike.*${tel}*,telefono2.ilike.*${tel}*`;
}

function debounce(funcion, espera = 300) {
  let temporizador;
  return (...argumentos) => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => funcion(...argumentos), espera);
  };
}

/* ---------- Fechas (siempre en hora de Bogotá) ---------- */
const ZONA = "America/Bogota";
const hoyISO = () => new Date().toLocaleDateString("en-CA", { timeZone: ZONA }); // AAAA-MM-DD

function sumarDias(fechaISO, dias) {
  const [a, m, d] = fechaISO.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}
const diasEntre = (desde, hasta) =>
  Math.round((Date.parse(hasta + "T00:00:00Z") - Date.parse(desde + "T00:00:00Z")) / 86400000);
const inicioDiaBogota = (fechaISO) => new Date(fechaISO + "T00:00:00-05:00").toISOString();
const bogotaAISO = (valor) => new Date(valor + ":00-05:00").toISOString(); // "AAAA-MM-DDTHH:MM"

const diaDe = (f) => new Date(f).toLocaleDateString("en-CA", { timeZone: ZONA });
const horaDe = (f) =>
  new Date(f).toLocaleTimeString("en-GB", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });
const diaTexto = (fechaISO) =>
  new Date(fechaISO + "T12:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
// En pantalla todas las fechas se ven igual: dd/mm/aaaa (ver fechaCorta más abajo).
const fechaTexto = (f) => fechaCorta(f);
const fechaHoraTexto = (f) => `${fechaCorta(diaDe(f))} · ${horaTexto(f)}`;
// Para mensajes de WhatsApp: "18 de octubre".
const fechaMensaje = (f) =>
  f ? new Date(String(f).slice(0, 10) + "T12:00:00").toLocaleDateString("es-CO", { day: "numeric", month: "long" }) : "";
const horaTexto = (f) =>
  new Date(f).toLocaleTimeString("es-CO", { timeZone: ZONA, hour: "numeric", minute: "2-digit" });
const fechaLarga = () =>
  new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA });

// Lista de horas cada 30 minutos (7:00 a. m. a 8:00 p. m.) para elegir sin escribir.
function opcionesHora(seleccionada = "10:00") {
  const horas = [];
  for (let h = 7; h <= 20; h++) {
    for (const m of ["00", "30"]) {
      if (h === 20 && m === "30") continue;
      horas.push(`${String(h).padStart(2, "0")}:${m}`);
    }
  }
  if (seleccionada && !horas.includes(seleccionada)) {
    horas.push(seleccionada);
    horas.sort();
  }
  return horas.map((v) => {
    const [h, m] = v.split(":").map(Number);
    return `<option value="${v}"${v === seleccionada ? " selected" : ""}>${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}</option>`;
  }).join("");
}

/* ---------- Precios, baño medicado y WhatsApp ---------- */
// El precio sugerido depende de estos tres nombres de servicio. No los renombres.
const COLUMNA_PRECIO = { "Baño": "precio_bano", "Corte": "precio_corte", "Corte y baño": "precio_corte_bano", "Uñas": "precio_unas" };
const SERVICIOS_CON_BANO = ["Baño", "Corte y baño"]; // los únicos que pueden ser medicados
// Bebé: si la mascota es bebé y el servicio es Baño, se usa el precio "Bebé" de la raza (si no tiene, el normal).
function precioRaza(raza, servicio, bebe = false) {
  if (bebe && servicio === "Baño" && raza && raza.precio_bano_bebe != null) return raza.precio_bano_bebe;
  const columna = COLUMNA_PRECIO[servicio];
  return raza && columna ? (raza[columna] ?? null) : null;
}

/* ---------- Edad y bebé (v22): es bebé hasta los meses que define la empresa (6 por defecto) ---------- */
const bebeDisponible = () => !!estado.negocio && "meses_bebe" in estado.negocio; // la base ya tiene v22
const mesesBebe = () => Number((estado.negocio && estado.negocio.meses_bebe) || 6);
function mesesEntre(desdeISO, hastaISO) {
  const [a1, m1, d1] = desdeISO.split("-").map(Number), [a2, m2, d2] = hastaISO.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}
const esBebe = (nacimiento, fechaISO = hoyISO()) => !!nacimiento && fechaISO >= nacimiento && mesesEntre(nacimiento, fechaISO) < mesesBebe();
function textoEdad(nacimiento, fechaISO = hoyISO()) {
  if (!nacimiento || fechaISO < nacimiento) return "";
  const meses = mesesEntre(nacimiento, fechaISO);
  if (meses < 1) { const dias = diasEntre(nacimiento, fechaISO); return `${dias} ${dias === 1 ? "día" : "días"}`; }
  if (meses < 24) return `${meses} ${meses === 1 ? "mes" : "meses"}`;
  return `${Math.floor(meses / 12)} años`;
}

/* ---------- Cumpleaños (v25) ---------- */
// Próximo cumpleaños desde hoy. Quien nació un 29 de febrero celebra el 28 si el año no es bisiesto (igual que la base).
function proximoCumple(nacimiento, hoy = hoyISO()) {
  if (!nacimiento) return null;
  const [an, mn, dn] = String(nacimiento).slice(0, 10).split("-").map(Number);
  const enAnio = (a) => {
    const bisiesto = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
    const d = mn === 2 && dn === 29 && !bisiesto ? 28 : dn;
    return `${a}-${String(mn).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  const anio = Number(hoy.slice(0, 4));
  const fecha = enAnio(anio) >= hoy ? enAnio(anio) : enAnio(anio + 1);
  return { fecha, anios: Number(fecha.slice(0, 4)) - an, dias: diasEntre(hoy, fecha) };
}
// Cumple esta semana (hoy y los 6 días siguientes), desde el primer año
const cumpleEstaSemana = (nacimiento) => { const c = proximoCumple(nacimiento); return c && c.anios >= 1 && c.dias <= 6 ? c : null; };
const textoAnios = (n) => `${n} ${n === 1 ? "año" : "años"}`;
const textoCuandoCumple = (c) => c.dias === 0 ? "hoy" : c.dias === 1 ? "mañana"
  : "el " + new Date(c.fecha + "T12:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
function htmlEtiquetaCumple(nacimiento) {
  const c = cumpleEstaSemana(nacimiento);
  if (!c) return "";
  const texto = c.dias === 0 ? `¡Hoy cumple ${textoAnios(c.anios)}!` : `Cumple ${textoAnios(c.anios)} ${textoCuandoCumple(c)}`;
  return ` <span class="etiqueta-cumple">${icono("pastel", { tam: 14 })} ${esc(texto)}</span>`;
}
const MENSAJE_CUMPLE_VITAL = `¡Hola, {cliente}!

En {negocio} sabemos que {mascota} cumple {edad} {cuando}, ¡y queremos celebrarlo contigo!

¿Te gustaría agendarle un baño de cumpleaños para que llegue a su día limpio, perfumado y consentido?

¡Un abrazo enorme para {mascota}!`;
const CAMPOS_MENSAJE_CUMPLE = { cliente: "nombre del cliente", mascota: "nombre de la mascota", edad: "años que cumple", cuando: "hoy, mañana o el día", negocio: "tu negocio" };
const cumpleDisponible = () => !!estado.negocio && "mensaje_cumpleanos" in estado.negocio; // la base ya tiene v25
// Llena el mensaje de la empresa (o el de Vital) con los datos de la mascota
function mensajeCumple(p, plantilla = (estado.negocio && estado.negocio.mensaje_cumpleanos) || MENSAJE_CUMPLE_VITAL) {
  const c = { fecha: p.cumple, anios: p.anios, dias: p.dias_faltan };
  const datos = { cliente: primerNombre(p.cliente), mascota: p.mascota, edad: textoAnios(p.anios), cuando: textoCuandoCumple(c), negocio: nombreNegocio() };
  return plantilla.replace(/\{(\w+)\}/g, (todo, campo) => (campo in datos ? datos[campo] : todo));
}

// Casilla "baño medicado" con su recargo (+$8.000 / +$16.000 según el tamaño).
function htmlMedicado(p, medicado = false, recargo = "") {
  return `<div class="medicado" id="${p}-bloque">
    <label class="casilla"><input type="checkbox" id="${p}-medicado"${medicado ? " checked" : ""}> Baño medicado (otro champú)</label>
    <div id="${p}-recargo-caja"${medicado ? "" : " hidden"}>
      <label for="${p}-recargo">Recargo por champú medicado</label>
      <div class="fila-recargo">
        <input id="${p}-recargo" type="number" min="0" step="any" value="${esc(recargo)}">
        <button type="button" class="chip" data-recargo="${p}" data-valor="8000">+$8.000</button>
        <button type="button" class="chip" data-recargo="${p}" data-valor="16000">+$16.000</button>
      </div>
      <p class="suave">Según el tamaño del perro. Se suma al precio.</p>
    </div></div>`;
}

// Conecta la casilla con el campo de precio: al marcarla suma el recargo y al
// desmarcarla lo resta. Devuelve { fijar(n) } para avisar cuánto recargo ya incluye el precio.
function conectarMedicado(p, idPrecio, alCambiar) {
  const casilla = $(`#${p}-medicado`), recargo = $(`#${p}-recargo`), precio = $(idPrecio);
  let aplicado = casilla.checked ? (Number(recargo.value) || 0) : 0;
  const ajustar = () => {
    const nuevo = casilla.checked ? (Number(recargo.value) || 0) : 0;
    if (precio && precio.value !== "") precio.value = Math.max(0, Number(precio.value) - aplicado + nuevo);
    aplicado = nuevo;
    $(`#${p}-recargo-caja`).hidden = !casilla.checked;
    if (alCambiar) alCambiar();
  };
  casilla.addEventListener("change", ajustar);
  recargo.addEventListener("input", ajustar);
  $$(`[data-recargo="${p}"]`).forEach((b) => b.addEventListener("click", () => {
    recargo.value = b.dataset.valor;
    casilla.checked = true;
    ajustar();
  }));
  return { fijar: (n) => { aplicado = n; } };
}

function enlaceWhatsApp(telefono, mensaje) {
  let numero = String(telefono ?? "").replace(/\D/g, "");
  if (numero.length === 10) numero = "57" + numero; // indicativo de Colombia
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

/* ---------- Avisos y errores ---------- */
let temporizadorAviso;
// accion (opcional): { texto: "Deshacer", alHacer: () => … } muestra un botón dentro del aviso.
function aviso(mensaje, esError = false, accion = null) {
  const caja = $("#aviso");
  caja.textContent = mensaje;
  caja.className = "visible" + (esError ? " error" : "") + (accion ? " con-accion" : "");
  if (accion) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = accion.texto;
    boton.addEventListener("click", () => { caja.className = ""; accion.alHacer(); });
    caja.append(" ", boton);
  }
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { caja.className = ""; }, accion ? 7000 : 3800);
}

function mensajeError(error) {
  const texto = (error && error.message) || String(error);
  if (/invalid login credentials/i.test(texto)) return "Correo o contraseña incorrectos.";
  if (/could not find the function|function .* does not exist/i.test(texto))
    return "Falta actualizar la base de datos: ejecuta en Supabase el SQL de esta versión.";
  if (/rate limit|too many requests|security purposes/i.test(texto))
    return "Se enviaron demasiados correos seguidos. Espera unos minutos e intenta de nuevo.";
  if (/should be different from the old password/i.test(texto))
    return "La nueva contraseña debe ser diferente a la anterior.";
  if (/password should be at least/i.test(texto)) return "La contraseña debe tener al menos 6 caracteres.";
  if (/does not exist|could not find the table|schema cache|column .* not found/i.test(texto))
    return "Falta actualizar la base de datos: ejecuta en Supabase el SQL de esta versión.";
  if (/failed to fetch|networkerror|load failed/i.test(texto))
    return "No hay conexión con la base de datos. Revisa tu internet y los datos de config.js.";
  if (/email not confirmed/i.test(texto))
    return "Aún no has confirmado tu correo. Busca el correo de confirmación que te enviamos (revisa también Spam o Promociones), toca el enlace y vuelve a entrar.";
  if (/jwt expired/i.test(texto)) return "Tu sesión venció. Vuelve a iniciar sesión.";
  if (/permission denied|row-level security/i.test(texto))
    return "No tienes permiso para hacer esto. Inicia sesión de nuevo.";
  if (/duplicate key|unique constraint/i.test(texto))
    return "Ya existe un registro con ese dato (por ejemplo, otro cliente con ese teléfono o una raza repetida).";
  if (/foreign key/i.test(texto)) return "No se puede completar: este dato está en uso en otro lugar.";
  // Mensajes que escribimos nosotros en la base con "raise exception" (código P0001, siempre en español
  // y pensados para la persona) se muestran tal cual. Así cada módulo nuevo no tiene que agregarse a una lista.
  if (error && error.code === "P0001" && texto && !/[a-z_]+\(|sql|select |relation /i.test(texto)) return texto;
  // Mensajes que escribimos nosotros en la base (en español) se muestran tal cual.
  if (/no tiene una invitación|database error saving new user/i.test(texto))
    return "Ese correo no tiene invitación. Pide al administrador de tu negocio que te invite y vuelve a intentar.";
  if (/user already registered/i.test(texto)) return "Ese correo ya tiene cuenta. Inicia sesión o usa «¿Olvidaste tu contraseña?».";
  if (/negocios_slug_key|duplicate key.*slug/i.test(texto)) return "Ya existe un negocio con esa dirección corta. Usa otra.";
  if (/^(Debes iniciar sesión|Escribe el motivo|Tu usuario no tiene un negocio|Solo el administrador puede invitar|Solo DALU|Ese correo|Escribe un correo válido|Rol no válido|Ese dato pertenece a otro negocio|El servicio no existe|La cita no existe|Una cita realizada no se puede reabrir|Elige el servicio|Debe quedar al menos un administrador|Ese teléfono ya pertenece|El segundo teléfono|El teléfono es obligatorio|La fecha de la visita|No tienes acceso a esa sede|Tu plan permite|Tu empresa está en pausa|Escribe un celular válido)/.test(texto)) return texto;
  // Errores de inicio de sesión y contraseñas (Supabase responde en inglés)
  if (/auth session missing|session.not.found|invalid refresh token|refresh token not found/i.test(texto))
    return "Tu sesión se cerró antes de terminar. Si estabas cambiando tu contraseña, pide un enlace nuevo en «¿Olvidaste tu contraseña?»; si no, vuelve a iniciar sesión.";
  if (/token has expired or is invalid|otp_expired|email link is invalid|link is invalid or has expired/i.test(texto))
    return "Este enlace ya se usó o venció. Pide uno nuevo en «¿Olvidaste tu contraseña?».";
  if (/error sending .*email|smtp|email address not authorized/i.test(texto))
    return "No pudimos enviar el correo en este momento. Espera unos minutos e intenta de nuevo; si sigue pasando, avísale a DALU.";
  if (/password should contain/i.test(texto)) return "La contraseña debe combinar letras minúsculas, mayúsculas y números.";
  if (/weak|pwned|known to be/i.test(texto) && /password/i.test(texto)) return "Esa contraseña es muy fácil de adivinar. Usa otra.";
  if (/unable to validate email|invalid format|email address .* is invalid/i.test(texto)) return "Escribe un correo válido.";
  if (/reauthenticat/i.test(texto)) return "Por seguridad, vuelve a iniciar sesión y cambia la contraseña de nuevo.";
  if (/signups? not allowed|signup is disabled/i.test(texto)) return "En este momento no se pueden crear cuentas. Avísale a DALU.";
  if (/user not found/i.test(texto)) return "No encontramos una cuenta con ese correo.";
  // Cualquier otro error: mensaje en español para la persona; el detalle queda en la consola del navegador
  // (F12 → Consola) y en window.__ultimoError, para soporte.
  try { console.warn("[DALU Vital] Error sin traducir:", texto); window.__ultimoError = texto; } catch (e) { /* nada */ }
  return "No se pudo completar. Intenta de nuevo en un momento; si sigue pasando, avísale a DALU.";
}

function mostrarError(caja, error) {
  if (caja) caja.innerHTML = `<p class="mal">✖ ${esc(mensajeError(error))}</p>`;
}

const configurado =
  typeof SUPABASE_URL === "string" && typeof SUPABASE_ANON_KEY === "string" &&
  !SUPABASE_URL.includes("PEGA_AQUI") && !SUPABASE_ANON_KEY.includes("PEGA_AQUI");

// ¿Se abrió la página desde el enlace del correo "recuperar contraseña"?
// Se revisa ANTES de crear el cliente de Supabase, que es quien lee y limpia ese enlace.
// También el de "confirmar tu correo": al confirmarlo se entra directo con un aviso de bienvenida.
// Los enlaces sirven una sola vez: si se vuelve a abrir, Supabase responde con un error y aquí se
// explica sin suponer que era de contraseña.
const RECUPERACION = (() => {
  const h = location.hash + "&" + location.search;
  if (/type=recovery/.test(h)) return { modo: "nueva" };
  if (/type=(signup|invite|email)\b/.test(h) && /access_token=/.test(h)) return { modo: "confirmado" };
  if (/error_code=|error_description=/.test(h)) {
    return {
      modo: "error",
      texto: /otp_expired|expired/i.test(h)
        ? "Este enlace ya se usó o venció. Si ya confirmaste tu correo, entra con tu correo y contraseña. Si querías cambiar tu contraseña, pide un enlace nuevo en «¿Olvidaste tu contraseña?»."
        : "Este enlace no es válido. Entra con tu correo y contraseña o pide un enlace nuevo en «¿Olvidaste tu contraseña?».",
    };
  }
  return null;
})();

// Enlace de invitación: vital.dalu.pro/petgarden#invitado=correo → abre «Crear tu cuenta» con el correo escrito.
const INVITADO = (() => {
  const m = location.hash.match(/^#invitado=([^&]+)/);
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch (error) { return null; }
})();

const db = configurado && typeof supabase !== "undefined"
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

/* ---------- Tablas con orden y filtro por columna ---------- */
const sinTildes = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const ESTADO_TABLAS = {}; // recuerda orden y filtros de cada tabla mientras la página esté abierta

function comparar(a, b) {
  const vacioA = a === null || a === undefined || a === "", vacioB = b === null || b === undefined || b === "";
  if (vacioA || vacioB) return vacioA === vacioB ? 0 : vacioA ? 1 : -1; // los vacíos siempre al final
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "es", { sensitivity: "base", numeric: true });
}

/* columnas: [{ titulo, valor: (fila) => lo que se ordena,
                texto: (fila) => lo que se filtra (si no, se usa valor),
                filtro: "texto" | "lista" | false, ordenable: true|false, clase }]
   fila: (fila) => "<tr>…</tr>"     alPintar: (tbody, filasVisibles) => conectar botones */
// remoto (opcional): la base ordena, filtra y entrega de a páginas (para listas que crecen mucho).
//   { total, alCambiar(st), alVerMas() } — devuelve { actualizar(filas, total) } para repintar solo el cuerpo.
//   En modo remoto las columnas con filtro "lista" deben traer sus opciones (c.opciones).
function tablaInteractiva(caja, { id, columnas, filas, fila, alPintar, vacio = "No hay datos para mostrar.", remoto = null }) {
  const st = ESTADO_TABLAS[id] || (ESTADO_TABLAS[id] = { orden: null, dir: 1, filtros: {} });
  const textoDe = (c, r) => sinTildes(c.texto ? c.texto(r) : c.valor ? c.valor(r) : "");
  const opciones = (c) => c.opciones ? [...new Map(c.opciones.filter(Boolean).map((o) => [sinTildes(o), o])).entries()]
    : [...new Map(filas.map((r) => {
    const original = String((c.texto ? c.texto(r) : c.valor(r)) ?? "").trim();
    return [sinTildes(original), original];
  }).filter(([clave]) => clave)).entries()].sort((a, b) => comparar(a[1], b[1]));
  // Si un filtro de lista quedó con un valor que ya no existe (por ejemplo, se borró la fila), se limpia.
  columnas.forEach((c, i) => {
    if (c.filtro === "lista" && st.filtros[i] && !remoto && !opciones(c).some(([clave]) => clave === st.filtros[i])) delete st.filtros[i];
  });

  caja.innerHTML = `<div class="tabla-scroll"><table class="interactiva">
    <thead><tr>${columnas.map((c, i) => `<th${c.clase ? ` class="${c.clase}"` : ""}>${c.ordenable === false
      ? esc(c.titulo)
      : `<button type="button" class="orden" data-col="${i}" title="Ordenar por ${esc(c.titulo)}">${esc(c.titulo)} <span class="flecha-orden" aria-hidden="true"></span></button>`}</th>`).join("")}</tr>
    <tr class="fila-filtros">${columnas.map((c, i) => `<th${c.filtro ? ` data-label="${esc(c.titulo)}"` : ""}>${c.filtro === "lista"
      ? `<select data-filtro-col="${i}" aria-label="Filtrar ${esc(c.titulo)}"><option value="">Todos</option>${opciones(c).map(([clave, original]) =>
          `<option value="${esc(clave)}"${st.filtros[i] === clave ? " selected" : ""}>${esc(original)}</option>`).join("")}</select>`
      : c.filtro === "texto"
        ? `<input type="search" data-filtro-col="${i}" value="${esc(st.filtros[i] ?? "")}" placeholder="Filtrar…" aria-label="Filtrar ${esc(c.titulo)}">`
        : c.filtro === "fecha"
          ? `<input type="date" data-filtro-col="${i}" value="${esc(st.filtros[i] ?? "")}" data-vacio="Cualquier día" aria-label="Filtrar ${esc(c.titulo)} por día">`
          : ""}</th>`).join("")}</tr></thead>
    <tbody></tbody></table></div>
    <div class="pie-tabla"><p class="suave conteo" aria-live="polite"></p>
      <button type="button" class="btn chico alt limpiar-filtros" hidden>✕ Limpiar filtros</button></div>
    ${remoto ? '<button type="button" class="btn alt ver-mas-tabla" hidden>Ver más</button>' : ""}`;

  const tbody = $("tbody", caja), conteo = $(".conteo", caja);
  let total = remoto ? remoto.total : filas.length;
  function pintarCuerpo() {
    let lista = remoto ? filas : filas.filter((r) => columnas.every((c, i) => {
      const f = st.filtros[i];
      if (!f) return true;
      if (c.filtro === "fecha") return String(c.dia ? c.dia(r) : c.valor(r) ?? "").slice(0, 10) === f;
      return c.filtro === "lista" ? textoDe(c, r) === f : textoDe(c, r).includes(sinTildes(f));
    }));
    if (!remoto && st.orden !== null && columnas[st.orden]) {
      const c = columnas[st.orden];
      lista = lista.slice().sort((a, b) => comparar(c.valor(a), c.valor(b)) * st.dir);
    }
    tbody.innerHTML = lista.length ? lista.map(fila).join("")
      : `<tr class="vacia"><td colspan="${columnas.length}" class="suave">${esc(vacio)}</td></tr>`;
    // En el celular cada fila se ve como tarjeta: cada dato lleva el nombre de su columna.
    if (lista.length) $$("tr", tbody).forEach((tr) => Array.from(tr.children).forEach((td, i) => {
      if (columnas[i] && columnas[i].titulo) td.dataset.label = columnas[i].titulo;
      td.innerHTML = `<div class="celda">${td.innerHTML}</div>`;
    }));
    const de = remoto ? total : filas.length;
    conteo.textContent = lista.length === de
      ? `${de.toLocaleString("es-CO")} ${de === 1 ? "registro" : "registros"}`
      : `Mostrando ${lista.length.toLocaleString("es-CO")} de ${de.toLocaleString("es-CO")} registros`;
    if (remoto) {
      const verMas = $(".ver-mas-tabla", caja), faltan = de - lista.length;
      verMas.hidden = faltan <= 0;
      verMas.textContent = `Ver ${Math.min(faltan, remoto.pagina || 50)} más`;
    }
    $$("button.orden", caja).forEach((b) => {
      const activa = Number(b.dataset.col) === st.orden;
      b.closest("th").setAttribute("aria-sort", activa ? (st.dir === 1 ? "ascending" : "descending") : "none");
      $(".flecha-orden", b).textContent = activa ? (st.dir === 1 ? "▲" : "▼") : "↕";
    });
    // "Limpiar filtros" solo aparece si hay algún filtro u orden puesto.
    const hayFiltros = Object.values(st.filtros).some(Boolean) || st.orden !== null;
    $(".limpiar-filtros", caja).hidden = !hayFiltros;
    if (alPintar) alPintar(tbody, lista);
  }
  $(".limpiar-filtros", caja).addEventListener("click", () => {
    st.filtros = {};
    st.orden = null;
    st.dir = 1;
    if (remoto) {
      $$("[data-filtro-col]", caja).forEach((e) => { e.value = ""; });
      return remoto.alCambiar(st);
    }
    tablaInteractiva(caja, { id, columnas, filas, fila, alPintar, vacio }); // se vuelve a dibujar con todo vacío
  });
  const avisarCambio = remoto ? debounce(() => remoto.alCambiar(st), 300) : null;
  if (remoto) $(".ver-mas-tabla", caja).addEventListener("click", (e) => { e.target.disabled = true; remoto.alVerMas(); });
  $$("button.orden", caja).forEach((b) => b.addEventListener("click", () => {
    const col = Number(b.dataset.col);
    if (st.orden !== col) { st.orden = col; st.dir = 1; }
    else if (st.dir === 1) st.dir = -1;
    else st.orden = null; // tercer clic: sin orden
    if (remoto) return remoto.alCambiar(st);
    pintarCuerpo();
  }));
  $$("[data-filtro-col]", caja).forEach((entrada) => entrada.addEventListener("input", () => {
    st.filtros[Number(entrada.dataset.filtroCol)] = entrada.value;
    if (remoto) return avisarCambio();
    pintarCuerpo();
  }));
  pintarCuerpo();
  return {
    // Repinta solo el cuerpo (los filtros y su foco se quedan como están)
    actualizar(nuevas, nuevoTotal) {
      filas = nuevas;
      if (nuevoTotal != null) total = nuevoTotal;
      const verMas = $(".ver-mas-tabla", caja);
      if (verMas) verMas.disabled = false;
      pintarCuerpo();
    },
  };
}

// Trae TODAS las filas de una consulta (Supabase entrega máximo 1.000 por vez).
async function traerTodo(crearConsulta) {
  const tam = 1000;
  let desde = 0, todo = [];
  for (;;) {
    const filas = await q(crearConsulta().range(desde, desde + tam - 1));
    todo = todo.concat(filas);
    if (filas.length < tam) return todo;
    desde += tam;
  }
}

// Carga un script externo solo cuando se necesita (por ejemplo, la librería de Excel).
const scriptsCargados = {};
function cargarScript(url) {
  if (!scriptsCargados[url]) {
    scriptsCargados[url] = new Promise((resolver, rechazar) => {
      const s = document.createElement("script");
      s.src = url;
      s.onload = resolver;
      s.onerror = () => { delete scriptsCargados[url]; rechazar(new Error("No se pudo descargar la librería. Revisa tu internet.")); };
      document.head.appendChild(s);
    });
  }
  return scriptsCargados[url];
}

/* ---------- Fechas cortas (dd/mm/aaaa) ---------- */
const fechaCorta = (f) => {
  if (!f) return "—";
  // Una fecha con hora (creado_en, anulado_en…) viene en UTC: se pasa al día de Bogotá.
  // Ej.: 2026-10-29T03:50Z es el 28/10 a las 10:50 p. m. en Bogotá.
  const texto = String(f);
  const dia = /[T ]\d{2}:\d{2}/.test(texto) ? diaDe(texto) : texto.slice(0, 10);
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
};
// "2026-11-04" → "4 de noviembre de 2026"
const fechaPago = (f) => {
  if (!f) return "—";
  const [a, m, d] = String(f).slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
};
// Mismo día del mes siguiente (31 de enero → 28/29 de febrero)
const masUnMes = (f) => {
  const [a, m, d] = String(f).slice(0, 10).split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(d, ultimoDia))).toISOString().slice(0, 10);
};
// Días que faltan desde hoy (Colombia) hasta una fecha AAAA-MM-DD (negativo = ya pasó)
const diasHasta = (f) => {
  const utc = (x) => { const [a, m, d] = String(x).slice(0, 10).split("-").map(Number); return Date.UTC(a, m - 1, d); };
  return Math.round((utc(f) - utc(hoyISO())) / 86400000);
};
// Estado de la suscripción según la fecha de renovación (próximo pago).
// Amable: amarillo cerca de la fecha y en los días de gracia; rojo solo después.
// Días de gracia después de la fecha de renovación. Pasados esos días, DALU decide (a mano) si pausa la empresa.
const DIAS_GRACIA = 4;
function estadoPago(proximo) {
  if (!proximo) return { texto: "Sin pagos registrados", clase: "gris" };
  const dias = diasHasta(proximo);
  if (dias < -DIAS_GRACIA) return { texto: "Renovación vencida", clase: "atrasada", dias, aviso: true };
  if (dias < 0) return { texto: "Renovación pendiente", clase: "", dias, aviso: true };
  if (dias === 0) return { texto: "Se renueva hoy", clase: "", dias, aviso: true };
  if (dias === 1) return { texto: "Se renueva mañana", clase: "", dias, aviso: true };
  if (dias <= 5) return { texto: `Se renueva en ${dias} días`, clase: "", dias };
  return { texto: "Al día", clase: "ok", dias };
}
// Mensaje para la empresa según cuántos días faltan o pasaron (Hoy y Suscripción).
function textoAvisoPago(proximo, plan = "") {
  const est = estadoPago(proximo);
  if (!est.aviso) return "";
  const elPlan = plan ? `tu plan ${plan}` : "tu plan";
  const limite = fechaPago(sumarDias(String(proximo).slice(0, 10), DIAS_GRACIA));
  if (est.dias === 1) return `Mañana, ${fechaPago(proximo)}, se renueva ${elPlan}. Paga a tiempo para seguir usando ${NOMBRE_PRODUCTO} sin interrupciones.`;
  if (est.dias === 0) return `Hoy se renueva ${elPlan}. Cuando pagues, envíanos el comprobante por WhatsApp y lo registraremos.`;
  if (est.dias === -DIAS_GRACIA) return `Hoy es el último día para pagar tu renovación. Desde mañana tu empresa puede pasar a pausa: podrán consultar, pero no agendar ni hacer cambios.`;
  if (est.dias < 0 && est.dias > -DIAS_GRACIA) {
    const n = -est.dias;
    return `Tu renovación está pendiente desde el ${fechaPago(proximo)} (hace ${n} ${n === 1 ? "día" : "días"}). Tienes hasta el ${limite} para pagar; después tu empresa puede pasar a pausa (solo consulta).`;
  }
  return `Tu renovación está vencida desde el ${fechaPago(proximo)}. Tu empresa puede pasar a pausa (solo consulta) en cualquier momento. Paga y envíanos el comprobante para evitarlo.`;
}

/* ---------- Planes y contacto con DALU (marketing) ---------- */
let PLANES_CACHE = null;
async function planesDisponibles() {
  if (!PLANES_CACHE) PLANES_CACHE = await q(db.from("planes").select("*").order("orden"));
  return PLANES_CACHE;
}
// El plan siguiente que da más de algo ("max_usuarios" o "max_sedes")
async function siguientePlan(campo) {
  if (!estado.plan) return null;
  try {
    const planes = await planesDisponibles();
    const actual = planes.find((p) => p.id === estado.plan.id) || estado.plan;
    return planes.find((p) => p.orden > actual.orden && Number(p[campo]) > Number(actual[campo])) || null;
  } catch (error) {
    return null;
  }
}
const enlaceDalu = (mensaje) => enlaceWhatsApp(typeof DALU_WHATSAPP === "string" ? DALU_WHATSAPP : "", mensaje);
const mensajeMejorarPlan = (plan) =>
  `Hola, DALU. Soy ${nombreUsuario()} de ${nombreNegocio()}. Quiero ${plan ? `pasar al plan ${plan}` : "mejorar mi plan"} de DALU Vital.`;
const mensajeYaPague = () =>
  `Hola, DALU. Soy ${nombreUsuario()} de ${nombreNegocio()}. Ya pagué la renovación de DALU Vital. Te envío el comprobante.`;
// Aviso al llegar al límite del plan, con el siguiente plan y un botón para pedirlo
async function pintarAvisoLimite(caja, campo, sustantivo) {
  if (!caja) return;
  const siguiente = await siguientePlan(campo);
  caja.innerHTML = `Llegaste al máximo de ${sustantivo} de tu plan.
    ${siguiente ? `Con <strong>${esc(siguiente.nombre)}</strong> tienes hasta <strong>${siguiente[campo]}</strong>.` : "Escríbele a DALU para ampliarlo."}
    <a class="btn chico" target="_blank" rel="noopener" data-mejorar-plan href="${esc(enlaceDalu(mensajeMejorarPlan(siguiente && siguiente.nombre)))}">Quiero mejorar mi plan</a>`;
}

const diaSemanaCorto = (fechaISO) =>
  new Date(fechaISO + "T12:00:00").toLocaleDateString("es-CO", { weekday: "short" }).replace(".", "");
// Celda de fecha y hora de una cita: "18/10/2026" y debajo "dom · 1:00 p. m."
const htmlFechaHora = (fh) => {
  const d = diaDe(fh);
  return `<strong class="sin-salto">${fechaCorta(d)}</strong><div class="suave sin-salto">${esc(diaSemanaCorto(d))} · ${esc(horaTexto(fh))}</div>`;
};

/* ---------- Calendario propio para los campos de fecha ----------
   Cada <input type="date"> se cambia solo por un botón "18/10/2026 · dom" que abre un
   calendario en español. El campo original sigue guardando el valor (AAAA-MM-DD) y avisa
   con los eventos "input" y "change", así el resto del código no cambia. */
const NOMBRES_MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_CORTOS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];

function mejorarFecha(input) {
  if (input.dataset.mejorada) return;
  input.dataset.mejorada = "1";
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "campo-fecha";
  const etiqueta = input.id && document.querySelector(`label[for="${input.id}"]`);
  boton.setAttribute("aria-label", (etiqueta ? etiqueta.textContent.replace("*", "").trim() : input.getAttribute("aria-label") || "Fecha") + ": elegir fecha");
  input.classList.add("fecha-oculta");
  input.tabIndex = -1;
  input.setAttribute("aria-hidden", "true");
  input.after(boton);
  if (etiqueta) etiqueta.addEventListener("click", (e) => { e.preventDefault(); boton.focus(); boton.click(); });
  input._pintarFecha = () => {
    boton.innerHTML = input.value
      ? `<span class="cf-texto">${esc(fechaCorta(input.value))}</span><span class="cf-dia">${esc(diaSemanaCorto(input.value))}</span><span class="cf-icono" aria-hidden="true">${icono("agenda", { tam: 18 })}</span>`
      : `<span class="cf-texto cf-vacio">${esc(input.dataset.vacio || "Elegir fecha")}</span><span class="cf-icono" aria-hidden="true">${icono("agenda", { tam: 18 })}</span>`;
  };
  input.addEventListener("change", input._pintarFecha);
  input.addEventListener("input", input._pintarFecha);
  boton.addEventListener("click", () => abrirCalendario(input, boton));
  input._pintarFecha();
}

// Pone una fecha por código (y actualiza el botón que se ve).
function fijarFecha(input, valor) {
  if (!input) return;
  input.value = valor || "";
  if (input._pintarFecha) input._pintarFecha();
}

function elegirFecha(input, valor) {
  fijarFecha(input, valor);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function abrirCalendario(input, boton) {
  if (boton.dataset.calAbierto) { cerrarCalendario(); return; }
  cerrarCalendario();
  const hoy = hoyISO();
  const base = input.value || hoy;
  let anio = Number(base.slice(0, 4)), mes = Number(base.slice(5, 7)) - 1;
  const cal = document.createElement("div");
  cal.className = "calendario";
  cal.setAttribute("role", "dialog");
  cal.setAttribute("aria-label", "Elegir fecha");
  (boton.closest("dialog") || document.body).appendChild(cal);
  boton.dataset.calAbierto = "1";

  const pintar = () => {
    const primero = new Date(Date.UTC(anio, mes, 1));
    const huecos = (primero.getUTCDay() + 6) % 7; // semana empieza el lunes
    const diasMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
    let celdas = "";
    for (let i = 0; i < huecos; i++) celdas += "<span></span>";
    for (let d = 1; d <= diasMes; d++) {
      const iso = `${anio}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const clases = [iso === hoy ? "es-hoy" : "", iso === input.value ? "elegido" : ""].join(" ").trim();
      celdas += `<button type="button" data-fecha="${iso}"${clases ? ` class="${clases}"` : ""}${iso === input.value ? ' aria-pressed="true"' : ""}
        aria-label="${d} de ${NOMBRES_MES[mes]} de ${anio}">${d}</button>`;
    }
    cal.innerHTML = `<div class="cal-cabeza">
        <button type="button" data-mes="-1" aria-label="Mes anterior">‹</button>
        <strong>${NOMBRES_MES[mes].charAt(0).toUpperCase() + NOMBRES_MES[mes].slice(1)} ${anio}</strong>
        <button type="button" data-mes="1" aria-label="Mes siguiente">›</button>
      </div>
      <div class="cal-semana">${DIAS_CORTOS.map((d) => `<span>${d}</span>`).join("")}</div>
      <div class="cal-dias">${celdas}</div>
      <div class="cal-pie">
        <button type="button" data-cal="hoy">Hoy</button>
        ${input.required ? "" : '<button type="button" data-cal="borrar">Borrar</button>'}
      </div>`;
  };
  pintar();

  cal.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.mes) {
      mes += Number(b.dataset.mes);
      if (mes < 0) { mes = 11; anio--; } else if (mes > 11) { mes = 0; anio++; }
      pintar();
      return;
    }
    if (b.dataset.fecha) elegirFecha(input, b.dataset.fecha);
    else if (b.dataset.cal === "hoy") elegirFecha(input, hoy);
    else if (b.dataset.cal === "borrar") elegirFecha(input, "");
    cerrarCalendario();
    boton.focus();
  });

  // Teclado: flechas mueven el día (← → un día, ↑ ↓ una semana), RePág/AvPág cambian de mes,
  // Inicio/Fin van al primer/último día del mes, Enter o espacio eligen.
  cal.addEventListener("keydown", (e) => {
    const actual = e.target.closest("button[data-fecha]");
    if (!actual) return;
    const pasos = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let destino = null;
    if (pasos[e.key]) destino = sumarDias(actual.dataset.fecha, pasos[e.key]);
    else if (e.key === "PageUp" || e.key === "PageDown") {
      const [a, m, d] = actual.dataset.fecha.split("-").map(Number);
      const nuevo = new Date(Date.UTC(a, m - 1 + (e.key === "PageUp" ? -1 : 1), 1));
      const ultimo = new Date(Date.UTC(nuevo.getUTCFullYear(), nuevo.getUTCMonth() + 1, 0)).getUTCDate();
      nuevo.setUTCDate(Math.min(d, ultimo));
      destino = nuevo.toISOString().slice(0, 10);
    } else if (e.key === "Home") destino = actual.dataset.fecha.slice(0, 8) + "01";
    else if (e.key === "End") destino = $$("button[data-fecha]", cal).pop().dataset.fecha;
    if (!destino) return;
    e.preventDefault();
    const nuevoAnio = Number(destino.slice(0, 4)), nuevoMes = Number(destino.slice(5, 7)) - 1;
    if (nuevoAnio !== anio || nuevoMes !== mes) { anio = nuevoAnio; mes = nuevoMes; pintar(); }
    const b = $(`button[data-fecha="${destino}"]`, cal);
    if (b) b.focus();
  });

  // Se ubica debajo del botón (o encima si no cabe).
  const r = boton.getBoundingClientRect();
  const ancho = cal.offsetWidth, alto = cal.offsetHeight;
  let y = r.bottom + 4;
  if (y + alto > window.innerHeight - 8) y = Math.max(8, r.top - alto - 4);
  cal.style.left = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)) + "px";
  cal.style.top = y + "px";
  const elegido = $("button.elegido", cal) || $("button.es-hoy", cal);
  if (elegido) elegido.focus();

  setTimeout(() => {
    document.addEventListener("click", cerrarCalendarioFuera, true);
    document.addEventListener("keydown", cerrarCalendarioEsc);
    window.addEventListener("resize", cerrarCalendario);
  }, 0);
}
function cerrarCalendario() {
  $$(".calendario").forEach((c) => c.remove());
  $$("[data-cal-abierto]").forEach((b) => b.removeAttribute("data-cal-abierto"));
  document.removeEventListener("click", cerrarCalendarioFuera, true);
  document.removeEventListener("keydown", cerrarCalendarioEsc);
  window.removeEventListener("resize", cerrarCalendario);
}
function cerrarCalendarioFuera(e) {
  if (e.target.closest(".calendario")) return;
  const mismo = e.target.closest("[data-cal-abierto]");
  cerrarCalendario();
  if (mismo) e.stopPropagation();
}
function cerrarCalendarioEsc(e) { if (e.key === "Escape") cerrarCalendario(); }

// Cualquier campo de fecha que aparezca en la página se mejora solo.
function vigilarFechas() {
  $$('input[type="date"]').forEach(mejorarFecha);
  new MutationObserver((cambios) => {
    for (const c of cambios) for (const n of c.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches && n.matches('input[type="date"]')) mejorarFecha(n);
      if (n.querySelectorAll) n.querySelectorAll('input[type="date"]').forEach(mejorarFecha);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

/* ---------- Menú de acciones "⋯" (se abre encima de todo, también dentro de tablas) ---------- */
// opciones: [{ texto, peligro?, alHacer }]
function abrirMenu(boton, opciones) {
  cerrarMenu();
  const menu = document.createElement("div");
  menu.className = "menu-flotante";
  menu.setAttribute("role", "menu");
  opciones.forEach((o) => {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("role", "menuitem");
    item.textContent = o.texto;
    if (o.peligro) item.className = "peligro";
    item.addEventListener("click", () => { cerrarMenu(); o.alHacer(); });
    menu.appendChild(item);
  });
  (boton.closest("dialog") || document.body).appendChild(menu);
  const r = boton.getBoundingClientRect();
  const ancho = menu.offsetWidth, alto = menu.offsetHeight;
  let x = Math.min(r.right - ancho, window.innerWidth - ancho - 8);
  let y = r.bottom + 4;
  if (y + alto > window.innerHeight - 8) y = Math.max(8, r.top - alto - 4);
  menu.style.left = Math.max(8, x) + "px";
  menu.style.top = y + "px";
  boton.setAttribute("aria-expanded", "true");
  menu.dataset.dueno = "1";
  boton.dataset.menuAbierto = "1";
  menu.querySelector("button").focus();
  setTimeout(() => {
    document.addEventListener("click", cerrarMenuFuera, true);
    window.addEventListener("scroll", cerrarMenu, true);
    window.addEventListener("resize", cerrarMenu);
    document.addEventListener("keydown", cerrarMenuEsc);
  }, 0);
}
function cerrarMenu() {
  $$(".menu-flotante").forEach((m) => m.remove());
  $$("[data-menu-abierto]").forEach((b) => { b.removeAttribute("data-menu-abierto"); b.setAttribute("aria-expanded", "false"); });
  document.removeEventListener("click", cerrarMenuFuera, true);
  window.removeEventListener("scroll", cerrarMenu, true);
  window.removeEventListener("resize", cerrarMenu);
  document.removeEventListener("keydown", cerrarMenuEsc);
}
function cerrarMenuFuera(e) {
  if (e.target.closest(".menu-flotante")) return;
  const mismoBoton = e.target.closest("[data-menu-abierto]");
  cerrarMenu();
  if (mismoBoton) e.stopPropagation(); // un segundo clic en ⋯ solo cierra el menú
}
function cerrarMenuEsc(e) { if (e.key === "Escape") cerrarMenu(); }
const botonMenu = (id, etiqueta = "Más acciones") =>
  `<button type="button" class="btn chico alt solo-icono" data-menu="${id}" aria-haspopup="menu" aria-expanded="false" title="${esc(etiqueta)}" aria-label="${esc(etiqueta)}">⋯</button>`;

/* ---------- Pedir el motivo de una cancelación ---------- */
const MOTIVOS_RAPIDOS = ["El cliente canceló", "El cliente no llegó", "Error al registrar", "Precio o servicio equivocado"];
function pedirMotivo({ titulo, texto, aviso: advertencia = "", boton = "Sí, cancelar" }) {
  return new Promise((resolver) => {
    const dialogo = abrirDialogo(`<form id="form-motivo">
      <h2>${esc(titulo)}</h2>
      <p>${texto}</p>
      ${advertencia ? `<p class="aviso-fijo">${advertencia}</p>` : ""}
      <label for="m-motivo">Motivo *</label>
      <div class="filtros chips-motivo">${MOTIVOS_RAPIDOS.map((m) => `<button type="button" class="chip" data-motivo="${esc(m)}">${esc(m)}</button>`).join("")}</div>
      <input id="m-motivo" maxlength="200" placeholder="Escribe o elige un motivo">
      <p class="suave">Quedará registrado que lo cancelaste tú (${esc([nombreUsuario(), estado.sesion && estado.sesion.user && estado.sesion.user.email].filter(Boolean).join(" · "))}), con la fecha y la hora.</p>
      <p id="m-error" class="error" role="alert"></p>
      <div class="acciones">
        <button type="button" class="btn alt" id="m-volver">Volver</button>
        <button type="submit" class="btn peligro-lleno">${esc(boton)}</button>
      </div></form>`, "dialogo-motivo");
    let respuesta = null;
    $$("[data-motivo]", dialogo).forEach((b) => b.addEventListener("click", () => {
      $("#m-motivo").value = b.dataset.motivo;
      $$("[data-motivo]", dialogo).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    $("#m-volver").addEventListener("click", () => cerrarDialogo("dialogo-motivo"));
    $("#form-motivo").addEventListener("submit", (e) => {
      e.preventDefault();
      const motivo = $("#m-motivo").value.trim();
      if (!motivo) { $("#m-error").textContent = "Escribe o elige el motivo."; return; }
      respuesta = motivo;
      cerrarDialogo("dialogo-motivo");
    });
    dialogo.addEventListener("close", () => resolver(respuesta), { once: true });
    $("#m-motivo").focus();
  });
}

/* ---------- Confirmar una acción (reemplaza window.confirm, que en celular se ve feo) ----------
   confirmar({ titulo, texto, boton, peligro }) → Promise<true|false> */
function confirmar({ titulo, texto = "", boton = "Sí, continuar", peligro = false }) {
  return new Promise((resolver) => {
    const dialogo = abrirDialogo(`<form id="form-confirmar">
      <h2>${esc(titulo)}</h2>
      ${texto ? `<p>${esc(texto).replace(/\n/g, "<br>")}</p>` : ""}
      <div class="acciones">
        <button type="button" class="btn alt" id="c-volver">Volver</button>
        <button type="submit" class="btn${peligro ? " peligro-lleno" : ""}" id="c-si">${esc(boton)}</button>
      </div></form>`, "dialogo-confirmar");
    let respuesta = false;
    $("#c-volver").addEventListener("click", () => cerrarDialogo("dialogo-confirmar"));
    $("#form-confirmar").addEventListener("submit", (e) => {
      e.preventDefault();
      respuesta = true;
      cerrarDialogo("dialogo-confirmar");
    });
    dialogo.addEventListener("close", () => resolver(respuesta), { once: true });
    $("#c-volver").focus();
  });
}

// Texto "Cancelado por Jessica · 18/10/2026 10:30 a. m. · Motivo"
function htmlAuditoria(por, en, motivo, palabra = "") {
  if (!por && !en && !motivo) return "";
  return `<div class="auditoria">${palabra ? esc(palabra) + (por ? " por" : "") : (por ? "Por" : "")}${por ? ` <strong>${esc(por)}</strong>` : ""}${en ? ` · ${esc(fechaCorta(diaDe(en)))} ${esc(horaTexto(en))}` : ""}${motivo ? `<div>“${esc(motivo)}”</div>` : ""}</div>`;
}

/* ---------- WhatsApp: avisar que ya puede recoger la mascota ---------- */
// Solo el primer nombre del dueño, con mayúscula inicial ("maria de los angeles" → "Maria").
function primerNombre(nombre) {
  const palabra = String(nombre ?? "").trim().split(/\s+/)[0] || "";
  return palabra.charAt(0).toUpperCase() + palabra.slice(1);
}

function mensajeRecoger(cliente, mascota) {
  return `¡Hola, ${primerNombre(cliente)}! Ya puedes venir por ${mascota} en ${nombreNegocio()}.

¡Te esperamos!`;
}

// Recordatorio de una cita pendiente: nombre, mascota, fecha y hora (y el servicio).
function mensajeRecordatorioCita(cita) {
  const dia = diaDe(cita.fecha_hora);
  const hoy = hoyISO();
  const cuando = dia === hoy ? "hoy" : dia === sumarDias(hoy, 1) ? "mañana" : `el ${diaTexto(dia).replace(",", "")}`;
  const servicio = cita.servicio ? ` (${String(cita.servicio).toLowerCase()})` : "";
  const hora = horaTexto(cita.fecha_hora).replace(/\s+/g, " ");
  return `¡Hola, ${primerNombre(cita.cliente)}! Te recordamos la cita de ${cita.mascota}${servicio} en ${nombreNegocio()} ${cuando} a las ${hora}${hora.endsWith(".") ? "" : "."}

¡Te esperamos!`;
}

// Ventana para revisar el mensaje antes de abrir WhatsApp.
function abrirDialogoWhatsApp({ titulo, intro = "", cita, mensaje, boton = "Enviar por WhatsApp" }) {
  const telefono = cita.telefono || cita.telefono2;
  abrirDialogo(`<div>
    <h2>${esc(titulo)}</h2>
    ${intro}
    ${telefono
      ? `<p class="suave">Mensaje para ${esc(cita.cliente)} (${esc(telefono)}):</p>
         <p class="vista-mensaje">${esc(mensaje)}</p>`
      : '<p class="suave">Este cliente no tiene teléfono guardado.</p>'}
    <div class="acciones">
      <button type="button" class="btn alt" id="w-cerrar">Cerrar</button>
      ${telefono ? `<button type="button" class="btn" id="w-enviar">${esc(boton)}</button>` : ""}
    </div></div>`);
  $("#w-cerrar").addEventListener("click", () => cerrarDialogo());
  const enviar = $("#w-enviar");
  if (enviar) enviar.addEventListener("click", () => {
    window.open(enlaceWhatsApp(telefono, mensaje), "_blank", "noopener");
    cerrarDialogo();
  });
}

function abrirAvisoRecoger(cita) {
  abrirDialogoWhatsApp({
    titulo: "Servicio terminado",
    intro: `<p><strong>${esc(cita.mascota)}</strong> quedó registrado en el historial. ¿Le avisas que ya puede recogerlo?</p>`,
    cita,
    mensaje: mensajeRecoger(cita.cliente, cita.mascota),
    boton: "Avisar por WhatsApp",
  });
}

function abrirRecordatorioCita(cita) {
  abrirDialogoWhatsApp({
    titulo: "Recordar la cita",
    intro: `<p><strong>${esc(cita.mascota)}</strong> · ${esc(cita.servicio ?? "")} · ${esc(fechaCorta(diaDe(cita.fecha_hora)))} ${esc(horaTexto(cita.fecha_hora))}</p>`,
    cita,
    mensaje: mensajeRecordatorioCita(cita),
    boton: "Enviar recordatorio",
  });
}

// Ejecuta una consulta y devuelve los datos (o lanza el error).
async function q(consulta) {
  const { data, error } = await consulta;
  if (error) throw error;
  return data;
}
// Ejecuta una consulta de conteo y devuelve el número.
async function contar(consulta) {
  const { count, error } = await consulta;
  if (error) throw error;
  return count ?? 0;
}

/* ---------- Cuadros de diálogo (ventanas emergentes) ---------- */
function abrirDialogo(html, id = "dialogo") {
  let dialogo = document.getElementById(id);
  if (!dialogo) {
    dialogo = document.createElement("dialog");
    dialogo.id = id;
    document.body.appendChild(dialogo);
  }
  dialogo.innerHTML = html;
  if (!dialogo.open) dialogo.showModal();
  return dialogo;
}
function cerrarDialogo(id = "dialogo") {
  const dialogo = document.getElementById(id);
  if (dialogo && dialogo.open) dialogo.close();
}

/* ---------- Estado, logo, usuario, menú y pantallas ---------- */
const estado = { rol: null, sinRoles: false, sesion: null, usuarioId: null, busqueda: "", agendarPrefill: null,
  logoUrl: null, recuperacion: RECUPERACION, invitado: INVITADO, enPausa: false, negocio: null, esDalu: false,
  plan: null, sedes: [], sedesMias: [], sede: null, conSedes: false, vistaNomina: null };

/* ---------- Sedes y plan ---------- */
// La agenda es de cada sede. Clientes, mascotas e historial son de toda la empresa.
// estado.sede = sede en la que se está trabajando (se elige arriba si tienes más de una).
const sedeActualId = () => (estado.sede ? estado.sede.id : null);
// Filtra una consulta por la sede actual (si la base aún no tiene sedes, no filtra).
const conSede = (consulta, columna = "sede_id") => (estado.conSedes && estado.sede ? consulta.eq(columna, estado.sede.id) : consulta);
const nombreSede = (id) => (estado.sedes.find((s) => s.id === id) || {}).nombre || "";
// ¿El plan incluye este módulo? (sin plan, todo queda disponible)
const moduloActivo = (modulo) => !modulo || !estado.plan || estado.plan[modulo] !== false;
const claveSede = () => `dalu-vital-sede-${estado.usuarioId || ""}`;

async function cargarSedes() {
  estado.sedes = []; estado.sedesMias = []; estado.sede = null; estado.conSedes = false;
  if (!estado.sesion || !estado.negocio || !estado.negocio.id) return;
  try {
    const [sedes, mias] = await Promise.all([
      q(db.from("sedes").select("id,nombre,activo").eq("negocio_id", estado.negocio.id).order("id")),
      q(db.rpc("mis_sedes")),
    ]);
    estado.conSedes = true;
    estado.sedes = sedes;
    const ids = (mias || []).map(Number);
    estado.sedesMias = sedes.filter((s) => ids.includes(s.id) && s.activo);
    let guardada = null;
    try { guardada = Number(localStorage.getItem(claveSede())); } catch (error) { /* sin almacenamiento */ }
    estado.sede = estado.sedesMias.find((s) => s.id === guardada) || estado.sedesMias[0] || null;
  } catch (error) {
    // Base sin sedes (antes del SQL v13): una sola agenda, como antes.
    estado.conSedes = false;
  }
  refrescarSelectorSede();
}
function cambiarSede(id) {
  estado.sede = estado.sedesMias.find((s) => s.id === Number(id)) || estado.sede;
  try { localStorage.setItem(claveSede(), String(estado.sede.id)); } catch (error) { /* sin almacenamiento */ }
  aviso(`Estás en ${estado.sede.nombre}.`);
  montarPantalla(claveActual());
  if (typeof pintarJornada === "function") pintarJornada();
}
// Vuelve a dibujar el selector de sede de arriba (al agregar, renombrar o pausar una sede) (B06).
function refrescarSelectorSede() {
  const barra = $(".barra");
  if (!barra) return;
  const viejo = $(".sede-actual", barra);
  const plantilla = document.createElement("div");
  plantilla.innerHTML = htmlSelectorSede();
  const nuevo = plantilla.firstElementChild;
  if (viejo && nuevo) viejo.replaceWith(nuevo);
  else if (viejo) viejo.remove();
  else if (nuevo) $("#buscador", barra).after(nuevo);
  const selector = $("#sede-actual", barra);
  if (selector) selector.addEventListener("change", () => cambiarSede(selector.value));
}
function htmlSelectorSede() {
  if (!estado.conSedes || !estado.sede) return "";
  if (estado.sedesMias.length < 2) return `<span class="sede-actual" title="Sede">${icono("sedes", { tam: 17 })}${esc(estado.sede.nombre)}</span>`;
  return `<label class="sede-actual">${icono("sedes", { tam: 17 })}<span class="oculto-visual">Sede</span>
    <select id="sede-actual" aria-label="Sede en la que estás trabajando" title="Sede en la que estás trabajando ahora. Las sedes de cada colaborador se asignan en Usuarios → Cambiar sedes.">${estado.sedesMias.map((s) =>
      `<option value="${s.id}"${s.id === estado.sede.id ? " selected" : ""}>${esc(s.nombre)}</option>`).join("")}</select></label>`;
}

/* ---------- Negocio (cada cliente de DALU Vital) ---------- */
// Con sesión: el negocio del usuario. Sin sesión (entrada y videos públicos): el de la dirección
// (?negocio=petgarden), el último que se usó en este navegador o NEGOCIO_POR_DEFECTO de config.js.
// Si la base aún no tiene la tabla "negocios" (antes del SQL v11), "id" queda en null (modo anterior).
const CLAVE_NEGOCIO = "dalu-vital-negocio";
const negocioLegado = () => ({ id: null, nombre: typeof NOMBRE_NEGOCIO === "string" ? NOMBRE_NEGOCIO : NOMBRE_PRODUCTO, slug: null });
const nombreNegocio = () => (estado.negocio && estado.negocio.nombre) || NOMBRE_PRODUCTO;
// Carpeta del negocio en Storage ("" = archivos de antes, sin carpeta).
const carpetaNegocio = () => (estado.negocio && estado.negocio.id ? String(estado.negocio.id) : "");
const enCarpeta = (nombre) => (carpetaNegocio() ? `${carpetaNegocio()}/${nombre}` : nombre);

function recordarNegocio(negocio) {
  try {
    if (negocio && negocio.id) localStorage.setItem(CLAVE_NEGOCIO, JSON.stringify({ id: negocio.id, nombre: negocio.nombre, slug: negocio.slug }));
  } catch (error) { /* sin almacenamiento: no pasa nada */ }
}
function negocioRecordado() {
  try { return JSON.parse(localStorage.getItem(CLAVE_NEGOCIO) || "null"); } catch (error) { return null; }
}
// Enlace de cada negocio: https://vital.dalu.pro/petgarden (y /petgarden#/videos).
// GitHub Pages no conoce "/petgarden": muestra 404.html, que vuelve a la página con ?negocio=petgarden
// y aquí se deja otra vez la dirección bonita.
const SLUG_VALIDO = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const enlacePublico = (slug, ruta = "") => `${location.origin}/${encodeURIComponent(slug)}${ruta ? "#/" + ruta : ""}`;
function negocioPedido() {
  const porParametro = new URLSearchParams(location.search).get("negocio");
  const porRuta = location.pathname.replace(/^\/+|\/+$/g, "").split("/")[0];
  const slug = String(porParametro || (SLUG_VALIDO.test(porRuta) && porRuta !== "index" ? porRuta : "")).trim().toLowerCase();
  return SLUG_VALIDO.test(slug) ? slug : null;
}
// ?negocio=petgarden → /petgarden (sin recargar), para que el enlace se vea limpio.
function direccionBonita(slug) {
  if (!slug || !new URLSearchParams(location.search).has("negocio") || !/^\/(index\.html)?$/.test(location.pathname)) return;
  const resto = new URLSearchParams(location.search);
  resto.delete("negocio");
  const extra = resto.toString();
  try { history.replaceState(null, "", `/${slug}${extra ? "?" + extra : ""}${location.hash}`); } catch (error) { /* sin cambios */ }
}

async function cargarNegocioVisitante() {
  const pedido = negocioPedido();
  const recordado = negocioRecordado();
  const slug = (pedido || (recordado && recordado.slug) ||
    (typeof NEGOCIO_POR_DEFECTO === "string" ? NEGOCIO_POR_DEFECTO : "")).trim().toLowerCase();
  if (!slug) { estado.negocio = null; return; }
  try {
    const { data, error } = await db.from("negocios").select("id,nombre,slug").eq("slug", slug).maybeSingle();
    if (error) throw error;
    estado.negocio = data || null;
    if (data && pedido) { recordarNegocio(data); direccionBonita(data.slug); }
  } catch (error) {
    // Base sin la tabla "negocios" (antes del v11): todo funciona como antes.
    estado.negocio = /negocios|does not exist|schema cache/i.test((error && error.message) || "") ? negocioLegado() : recordado;
  }
}

// El logo vive en Supabase Storage (bucket público "logo"), en la carpeta del negocio.
// Se usa el más reciente. Pet Garden (negocio 1) conserva el logo que subió antes (sin carpeta).
async function cargarLogo() {
  estado.logoUrl = null;
  if (!estado.negocio) return;
  const buscar = async (carpeta) => {
    const { data, error } = await db.storage.from("logo")
      .list(carpeta, { limit: 10, sortBy: { column: "created_at", order: "desc" } });
    const archivo = !error && data ? data.find((f) => /^logo-/.test(f.name)) : null;
    return archivo ? db.storage.from("logo").getPublicUrl(carpeta ? `${carpeta}/${archivo.name}` : archivo.name).data.publicUrl : null;
  };
  try {
    estado.logoUrl = await buscar(carpetaNegocio());
    if (!estado.logoUrl && estado.negocio.id === 1) estado.logoUrl = await buscar("");
  } catch (error) {
    estado.logoUrl = null;
  }
}
const htmlLogo = (clase) => estado.logoUrl
  ? `<img class="${clase}" src="${esc(estado.logoUrl)}" alt="Logo de ${esc(nombreNegocio())}">`
  : `<span class="${clase} sin-logo" aria-hidden="true">${icono("clientes", { tam: 24 })}</span>`;

function nombreUsuario() {
  const u = estado.sesion && estado.sesion.user;
  const meta = (u && u.user_metadata) || {};
  return meta.nombre || meta.full_name || meta.name || "";
}

function pedirNombre() {
  const conJornada = typeof jornadaDisponible === "function" && jornadaDisponible();
  abrirDialogo(`<form id="form-nombre">
    <h2>Mi perfil</h2>
    ${conJornada ? `<section class="perfil-jornada" aria-label="Mi jornada de hoy">
      <h3>Mi jornada de hoy</h3><div class="jornada-marcar" data-jornada></div></section>` : ""}
    <label for="n-nombre">Tu nombre</label>
    <p class="suave pequeno">Aparece en la parte de abajo del menú.</p>
    <input id="n-nombre" value="${esc(nombreUsuario())}" maxlength="60" required>
    <p id="n-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="n-volver">Volver</button>
      <button type="submit" class="btn">Guardar</button>
    </div></form>
    <section class="perfil-clave" aria-labelledby="c-titulo">
      <h3 id="c-titulo">Contraseña</h3>
      <button type="button" class="btn alt chico" id="c-abrir" aria-expanded="false" aria-controls="form-mi-clave">Cambiar mi contraseña</button>
      <form id="form-mi-clave" hidden novalidate>
        <label for="c-nueva">Contraseña nueva</label>
        <input id="c-nueva" type="password" autocomplete="new-password" minlength="6" required>
        <label for="c-repetir">Escríbela otra vez</label>
        <input id="c-repetir" type="password" autocomplete="new-password" minlength="6" required>
        <label class="casilla"><input type="checkbox" id="c-ver"> Mostrar contraseñas</label>
        <p id="c-error" class="error" role="alert"></p>
        <div class="acciones">
          <button type="button" class="btn alt" id="c-cancelar">Cancelar</button>
          <button type="submit" class="btn">Guardar contraseña</button>
        </div>
      </form>
    </section>`);
  $("#n-volver").addEventListener("click", () => cerrarDialogo());
  montarCambioDeClave();
  if (conJornada) pintarJornada();
  $("#form-nombre").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    try {
      const { data, error } = await db.auth.updateUser({ data: { nombre: $("#n-nombre").value.trim() } });
      if (error) throw error;
      estado.sesion = { ...estado.sesion, user: data.user };
      cerrarDialogo();
      pintar();
    } catch (error) {
      $("#n-error").textContent = mensajeError(error);
    }
  });
}

// Mi perfil → Cambiar mi contraseña: sin correo, con la sesión abierta.
function textoErrorClave(error) {
  const m = String((error && (error.code || "") + " " + (error.message || "")) || "");
  if (/reauthentication|reauthenticate/i.test(m)) return "Por seguridad, cierra sesión, vuelve a entrar y cambia la contraseña enseguida.";
  if (/same_password|different from the old/i.test(m)) return "La contraseña nueva debe ser distinta a la que tienes ahora.";
  if (/weak_password|at least|should contain/i.test(m)) return "Esa contraseña es muy débil. Usa al menos 6 caracteres, mezclando letras y números.";
  if (/auth session missing|session.not.found|refresh token/i.test(m)) return "Tu sesión se cerró. Vuelve a entrar e inténtalo de nuevo.";
  return mensajeError(error);
}
function montarCambioDeClave() {
  const abrir = $("#c-abrir"), formulario = $("#form-mi-clave");
  if (!abrir || !formulario) return;
  const mostrar = (si) => {
    formulario.hidden = !si;
    abrir.hidden = si;
    abrir.setAttribute("aria-expanded", String(si));
    if (si) $("#c-nueva").focus();
    else { formulario.reset(); $("#c-error").textContent = ""; abrir.focus(); }
  };
  abrir.addEventListener("click", () => mostrar(true));
  $("#c-cancelar").addEventListener("click", () => mostrar(false));
  $("#c-ver").addEventListener("change", (e) => { $("#c-nueva").type = $("#c-repetir").type = e.target.checked ? "text" : "password"; });
  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const caja = $("#c-error"), boton = $("button[type=submit]", formulario);
    const clave = $("#c-nueva").value, repetida = $("#c-repetir").value;
    caja.textContent = "";
    if (clave.length < 6) { caja.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
    if (clave !== repetida) { caja.textContent = "Las dos contraseñas no son iguales."; return; }
    boton.disabled = true;
    boton.textContent = "Guardando…";
    try {
      const { error } = await db.auth.updateUser({ password: clave });
      if (error) throw error;
      cerrarDialogo();
      aviso("Listo: tu contraseña cambió. Úsala la próxima vez que entres.");
    } catch (error) {
      caja.textContent = textoErrorClave(error);
      boton.disabled = false;
      boton.textContent = "Guardar contraseña";
    }
  });
}

// Videos quedó oculto (su pantalla sigue en videos.js por si algún día se vuelve a usar).
const MENU = [
  { clave: "hoy", titulo: "Hoy", publica: false },
  { clave: "agendar", titulo: "Agendar", publica: false },
  { clave: "agenda", titulo: "Agenda", publica: false },
  { clave: "clientes", titulo: "Clientes y mascotas", publica: false },
  { clave: "reportes", titulo: "Reportes", publica: false, soloAdmin: true, modulo: "reportes" },
  { clave: "catalogos", titulo: "Catálogos", publica: false },
  { clave: "sedes", titulo: "Sedes", publica: false, soloAdmin: true },
  { clave: "usuarios", titulo: "Usuarios", publica: false, soloAdmin: true },
  { clave: "nomina", titulo: "Nómina", publica: false, soloAdmin: true, modulo: "nomina" },
  { clave: "suscripcion", titulo: "Suscripción", publica: false, soloAdmin: true },
  { clave: "negocios", titulo: "Negocios · DALU", publica: false, soloDalu: true },
];

// Menú agrupado: lo diario suelto y lo demás en grupos que se abren de a uno.
// Si de un grupo solo queda una opción visible (ej. el colaborador), se muestra suelta, sin grupo.
// Una pantalla nueva entra en un grupo existente: así el menú no crece.
const MENU_GRUPOS = [
  { clave: "hoy" },
  { grupo: "citas", titulo: "Citas", icono: "agenda", hijos: ["agendar", "agenda"] },
  { clave: "clientes" },
  { grupo: "equipo", titulo: "Equipo", icono: "usuarios", hijos: ["nomina", "usuarios"] },
  { grupo: "negocio", titulo: "Mi negocio", icono: "tienda", hijos: ["reportes", "catalogos", "sedes", "suscripcion"] },
  { clave: "negocios" },
];
// Celular: barra de abajo con lo que más se usa; "Más" abre el menú completo.
const BARRA_INFERIOR = [["hoy", "Hoy"], ["agendar", "Agendar"], ["agenda", "Agenda"], ["clientes", "Clientes"]];

/* ---------- Roles: administrador y empleado ---------- */
const esAdmin = () => estado.rol === "administrador";
const puedeVer = (m) => (!m.soloAdmin || esAdmin()) && (!m.soloDalu || estado.esDalu) && moduloActivo(m.modulo)
  && !(m.clave === "agendar" && estado.enPausa && !estado.esDalu); // en pausa no se agenda

// Lee el rol de la persona que inició sesión (tabla "perfiles").
async function cargarRol() {
  estado.plan = null;
  if (!estado.sesion) { estado.rol = null; estado.esDalu = false; return; }
  try {
    estado.enPausa = false;
    estado.empresaFinalizada = null;
    let { data, error } = await db.from("perfiles").select("rol,negocio_id,negocios(id,nombre,slug,estado,planes(*))")
      .eq("id", estado.sesion.user.id).maybeSingle();
    if (error && /estado/i.test(error.message || "")) {
      // Base sin el SQL v18 (sin estado de la empresa)
      ({ data, error } = await db.from("perfiles").select("rol,negocio_id,negocios(id,nombre,slug,planes(*))")
        .eq("id", estado.sesion.user.id).maybeSingle());
    }
    if (error && /plan/i.test(error.message || "")) {
      // Base sin planes (antes del SQL v13)
      ({ data, error } = await db.from("perfiles").select("rol,negocio_id,negocios(id,nombre,slug)")
        .eq("id", estado.sesion.user.id).maybeSingle());
    }
    if (error && /negocio/i.test(error.message || "")) {
      // Base sin multinegocio (antes del SQL v11): un solo negocio, como antes.
      ({ data, error } = await db.from("perfiles").select("rol").eq("id", estado.sesion.user.id).maybeSingle());
      if (!error) estado.negocio = negocioLegado();
    } else if (!error) {
      const negocio = data && data.negocios ? data.negocios : null;
      // Tiene empresa pero no se ve: DALU la finalizó (sin acceso).
      estado.negocioPausado = !!(data && data.negocio_id && !negocio);
      if (estado.negocioPausado) {
        try { const r = await db.rpc("mi_empresa_estado"); estado.empresaFinalizada = (r.data && r.data[0]) || null; } catch (e) { /* base sin v18 */ }
      }
      estado.plan = negocio && negocio.planes ? negocio.planes : null;
      estado.negocio = negocio ? { id: negocio.id, nombre: negocio.nombre, slug: negocio.slug, estado: negocio.estado || "activo" } : null;
      estado.enPausa = !!negocio && negocio.estado === "pausa";
      // Hasta qué edad es bebé (v22). Si la base aún no lo tiene, no se muestra nada de bebé.
      if (estado.negocio) {
        try {
          // Mensaje de cumpleaños (v25) en la misma consulta; si la base aún no lo tiene, solo meses_bebe.
          let r = await db.from("negocios").select("meses_bebe,mensaje_cumpleanos").eq("id", estado.negocio.id).maybeSingle();
          if (!r.error && r.data) estado.negocio.mensaje_cumpleanos = r.data.mensaje_cumpleanos ?? null;
          else r = await db.from("negocios").select("meses_bebe").eq("id", estado.negocio.id).maybeSingle();
          if (!r.error && r.data && r.data.meses_bebe != null) estado.negocio.meses_bebe = r.data.meses_bebe;
        } catch (e) { /* base sin v22 */ }
      }
      recordarNegocio(estado.negocio);
    }
    if (error) throw error;
    estado.rol = data ? data.rol : "empleado";
    try {
      const r = await db.rpc("es_dalu");
      estado.esDalu = !r.error && r.data === true;
    } catch (e) { estado.esDalu = false; }
  } catch (error) {
    // Solo si la base aún no tiene roles (SQL v8 sin ejecutar) todo sigue como antes.
    // Ante cualquier otro error se entra como empleado (lo más seguro).
    const texto = (error && error.message) || String(error);
    if (/perfiles|does not exist|could not find the table|schema cache/i.test(texto) && !/permission|row-level/i.test(texto)) {
      estado.rol = "administrador";
      estado.sinRoles = true;
      estado.negocio = negocioLegado();
    } else {
      estado.rol = "empleado";
    }
    console.warn("Rol:", texto);
  }
}

// Cada archivo de pantalla agrega la suya aquí: PANTALLAS.hoy = { html, despues }
const PANTALLAS = {};

function claveActual() {
  const hash = location.hash.replace(/^#\/?/, "");
  return MENU.some((m) => m.clave === hash) ? hash : "hoy";
}

function htmlConfiguracion() {
  return `<main class="login"><div class="tarjeta">
    <h1>Falta un paso</h1>
    <p>Abre el archivo <strong>config.js</strong> y revisa que tenga tres datos: la URL de Supabase,
    y tu clave pública. Después guarda el archivo y recarga esta página.</p>
    <p class="suave">Si ya lo hiciste y ves este mensaje, revisa tu internet: la librería de Supabase no se pudo cargar.</p>
  </div></main>`;
}

function htmlLogin() {
  return `<main class="acceso">
    <div class="acceso-caja">
      <section class="acceso-marca">
        <div class="acceso-logo">${htmlLogo("logo-login")}</div>
        <h1>${esc(nombreNegocio())}</h1>
        <p>Panel de administración</p>
      </section>
      <section class="acceso-form">
        <form id="form-login">
          <h2>Bienvenida</h2>
          <p class="suave">Entra para ver tu panel.</p>
          <label for="correo">Correo</label>
          <input id="correo" type="email" autocomplete="username" required>
          <label for="clave">Contraseña</label>
          <input id="clave" type="password" autocomplete="current-password" required>
          <p id="error-login" class="error" role="alert"></p>
          <button class="btn grande" type="submit">Entrar</button>
          <p class="suave centrado"><button type="button" class="enlace pequeno" id="olvide">¿Olvidaste tu contraseña?</button></p>
          <p class="suave centrado"><button type="button" class="enlace pequeno" id="crear-cuenta">¿Te invitaron? Crea tu cuenta</button></p>
        </form>
        <p class="firma-producto">Con tecnología de <strong>${esc(NOMBRE_PRODUCTO)}</strong></p>
      </section>
    </div>
  </main>`;
}

// Pantalla para escribir la contraseña nueva (se llega desde el enlace del correo).
function htmlNuevaClave() {
  return `<main class="acceso">
    <div class="acceso-caja">
      <section class="acceso-marca">
        <div class="acceso-logo">${htmlLogo("logo-login")}</div>
        <h1>${esc(nombreNegocio())}</h1>
        <p>Crea tu nueva contraseña</p>
      </section>
      <section class="acceso-form">
        <form id="form-clave">
          <h2>Nueva contraseña</h2>
          <p class="suave">Escríbela dos veces. Debe tener al menos 6 caracteres.</p>
          <label for="nueva-clave">Nueva contraseña</label>
          <input id="nueva-clave" type="password" autocomplete="new-password" minlength="6" required>
          <label for="nueva-clave2">Repite la contraseña</label>
          <input id="nueva-clave2" type="password" autocomplete="new-password" minlength="6" required>
          <label class="casilla"><input type="checkbox" id="ver-clave"> Mostrar contraseña</label>
          <p id="error-clave" class="error" role="alert"></p>
          <button class="btn grande" type="submit">Guardar contraseña</button>
          <p class="suave centrado"><button type="button" class="enlace pequeno" id="cancelar-clave">Cancelar</button></p>
        </form>
        <p class="firma-producto">Con tecnología de <strong>${esc(NOMBRE_PRODUCTO)}</strong></p>
      </section>
    </div>
  </main>`;
}

// El enlace para cambiar la contraseña ya no tiene sesión: se explica y se ofrece pedir otro.
function enlaceRecuperacionInactivo(caja) {
  caja.innerHTML = `Tu enlace para cambiar la contraseña ya no está activo (pudo vencer, o se cerró la sesión en otra pestaña).
    <button type="button" class="enlace" id="pedir-otro-enlace">Pedir un enlace nuevo</button>`;
  const boton = $("#form-clave button[type=submit]");
  if (boton) { boton.disabled = true; boton.textContent = "Guardar contraseña"; }
  $("#pedir-otro-enlace").addEventListener("click", async () => {
    // Se limpia la sesión aquí mismo (así el aviso de "salió" no vuelve a dibujar y cierra la ventana).
    estado.recuperacion = null; estado.sesion = null; estado.usuarioId = null;
    try { await db.auth.signOut(); } catch (e) { /* ya no había sesión */ }
    history.replaceState(null, "", location.pathname + location.search + "#/hoy");
    pintar();
    pedirRecuperacion();
  });
}

function montarNuevaClave() {
  const formulario = $("#form-clave");
  $("#ver-clave").addEventListener("change", (e) => {
    $("#nueva-clave").type = $("#nueva-clave2").type = e.target.checked ? "text" : "password";
  });
  $("#cancelar-clave").addEventListener("click", async () => {
    estado.recuperacion = null;
    await db.auth.signOut();
    pintar();
  });
  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const caja = $("#error-clave"), boton = $("button[type=submit]", formulario);
    const clave = $("#nueva-clave").value, repetida = $("#nueva-clave2").value;
    caja.textContent = "";
    if (clave.length < 6) { caja.textContent = "La contraseña debe tener al menos 6 caracteres."; return; }
    if (clave !== repetida) { caja.textContent = "Las dos contraseñas no son iguales."; return; }
    boton.disabled = true;
    boton.textContent = "Guardando…";
    try {
      // La sesión que abre el enlace del correo pudo cerrarse (otra pestaña cerró sesión, pasó mucho tiempo
      // o se abrió en otro navegador). Se revisa antes de guardar para explicarlo bien.
      const { data: actual } = await db.auth.getSession();
      if (!actual || !actual.session) { enlaceRecuperacionInactivo(caja); return; }
      const { error } = await db.auth.updateUser({ password: clave });
      if (error) {
        if (/auth session missing|session.not.found|refresh token/i.test(error.message || "")) { enlaceRecuperacionInactivo(caja); return; }
        throw error;
      }
      estado.recuperacion = null;
      history.replaceState(null, "", location.pathname + location.search + "#/hoy");
      pintar();
      aviso("¡Listo! Tu contraseña quedó actualizada.");
    } catch (error) {
      caja.textContent = mensajeError(error);
      boton.disabled = false;
      boton.textContent = "Guardar contraseña";
    }
  });
  $("#nueva-clave").focus();
}

// Ventana "¿Olvidaste tu contraseña?": envía el correo con el enlace.
function pedirRecuperacion() {
  abrirDialogo(`<form id="form-olvide">
    <h2>Recuperar contraseña</h2>
    <p class="suave">Escribe tu correo. Te enviaremos un enlace para crear una contraseña nueva.</p>
    <label for="o-correo">Correo</label>
    <input id="o-correo" type="email" autocomplete="username" value="${esc($("#correo") ? $("#correo").value.trim() : "")}" required>
    <p id="o-mensaje" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="o-volver">Volver</button>
      <button type="submit" class="btn">Enviar enlace</button>
    </div></form>`);
  $("#o-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-olvide").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const caja = $("#o-mensaje"), boton = $("button[type=submit]", evento.target);
    caja.className = "error";
    caja.textContent = "";
    if (location.protocol === "file:") {
      caja.textContent = "Estás abriendo el sitio como archivo de tu computador. El enlace del correo solo funciona con el sitio publicado en internet (por ejemplo, GitHub Pages).";
      return;
    }
    boton.disabled = true;
    boton.textContent = "Enviando…";
    try {
      const { error } = await db.auth.resetPasswordForEmail($("#o-correo").value.trim(), {
        redirectTo: location.origin + "/",
      });
      if (error) throw error;
      caja.className = "bien";
      caja.textContent = "Si el correo está registrado, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.";
      boton.textContent = "Enviado";
    } catch (error) {
      const m = String((error && error.message) || "");
      caja.textContent = /not authorized|rate limit|sending|smtp|email/i.test(m)
        ? "No pudimos enviarte el correo en este momento. Inténtalo en unos minutos o pídele a tu administrador que te ayude a entrar."
        : mensajeError(error);
      boton.disabled = false;
      boton.textContent = "Enviar enlace";
    }
  });
  $("#o-correo").focus();
}

// Crear cuenta: solo funciona si el administrador del negocio (o DALU) invitó ese correo.
function pedirCrearCuenta(correoInicial = "") {
  if (typeof correoInicial !== "string") correoInicial = "";
  abrirDialogo(`<form id="form-cuenta">
    <h2>Crear tu cuenta</h2>
    <p class="suave">${correoInicial ? "Tu correo ya está escrito: solo pon tu nombre y crea tu contraseña." : "Usa el mismo correo con el que te invitaron."}</p>
    <label for="cc-nombre">Tu nombre</label>
    <input id="cc-nombre" maxlength="60" autocomplete="name" required>
    <label for="cc-correo">Correo</label>
    <input id="cc-correo" type="email" autocomplete="username" required value="${esc(correoInicial)}">
    <label for="cc-clave">Contraseña (mínimo 6 caracteres)</label>
    <input id="cc-clave" type="password" autocomplete="new-password" minlength="6" required>
    <p id="cc-error" class="error" role="alert"></p>
    <div class="acciones">
      <button type="button" class="btn alt" id="cc-volver">Volver</button>
      <button type="submit" class="btn">Crear cuenta</button>
    </div></form>`);
  $("#cc-volver").addEventListener("click", () => cerrarDialogo());
  $("#form-cuenta").addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const boton = $("button[type=submit]", evento.target);
    boton.disabled = true;
    boton.textContent = "Creando…";
    try {
      const { data, error } = await db.auth.signUp({
        email: $("#cc-correo").value.trim(),
        password: $("#cc-clave").value,
        options: { data: { nombre: $("#cc-nombre").value.trim() }, emailRedirectTo: location.origin + "/" },
      });
      if (error) throw error;
      cerrarDialogo();
      if (!data.session) aviso("¡Listo! Revisa tu correo y confirma la cuenta para poder entrar.");
      else setTimeout(() => aviso(`¡Listo! Tu cuenta quedó creada. Te damos la bienvenida a ${nombreNegocio()}.`), 1500);
    } catch (error) {
      $("#cc-error").textContent = mensajeError(error);
      boton.disabled = false;
      boton.textContent = "Crear cuenta";
    }
  });
  $("#cc-nombre").focus();
}

// Inició sesión pero su usuario no está en ningún negocio (y no es de DALU).
function htmlSinNegocio() {
  if (estado.negocioPausado) {
    const empresa = estado.empresaFinalizada && estado.empresaFinalizada.nombre ? estado.empresaFinalizada.nombre : "Tu empresa";
    const correo = estado.sesion.user.email || "";
    return `<main class="login"><div class="tarjeta sin-acceso">
    <h1>${esc(empresa)} ya no tiene acceso</h1>
    <p>Entraste como <strong>${esc(correo)}</strong>.</p>
    <p>El servicio de <strong>${esc(empresa)}</strong> en ${esc(NOMBRE_PRODUCTO)} está <strong>finalizado</strong>, por eso no puedes ver ni registrar información.
    Los datos de la empresa no se borraron.</p>
    <p class="suave">Si crees que es un error o tu empresa quiere volver, comunícate con DALU.</p>
    <div class="acciones">
      <a class="btn" target="_blank" rel="noopener" href="${esc(enlaceDalu(`Hola, soy ${correo} de ${empresa}. Nuestro acceso a ${NOMBRE_PRODUCTO} aparece finalizado.`))}">Escribir a DALU</a>
      <button id="salir" class="btn alt">Cerrar sesión</button>
    </div>
  </div></main>`;
  }
  return `<main class="login"><div class="tarjeta">
    <h1>Tu usuario aún no tiene negocio</h1>
    <p>Iniciaste sesión como <strong>${esc(estado.sesion.user.email || "")}</strong>, pero todavía no estás en ningún negocio.
    Pide al administrador de tu negocio que te invite con este correo.</p>
    <button id="salir" class="btn">Cerrar sesión</button>
  </div></main>`;
}

function htmlPublico() {
  return `<div class="publico">
    <header class="cabecera"><span class="marca-lateral">${htmlLogo("logo-menu")}<span>${esc(nombreNegocio())}</span></span>
      <a class="btn alt" href="#/hoy">Entrar al panel</a></header>
    <main class="contenido"><section id="pantalla" tabindex="-1"></section></main>
  </div>`;
}

function htmlEnlaceMenu(m, clave) {
  return `<a href="#/${m.clave}"${m.clave === clave ? ' aria-current="page"' : ""}>${icono(m.clave)}<span>${esc(m.titulo)}</span></a>`;
}
function htmlMenu(clave) {
  const porClave = (k) => MENU.find((m) => m.clave === k);
  const enGrupo = new Set(MENU_GRUPOS.flatMap((g) => g.hijos || []));
  const partes = MENU_GRUPOS.map((g) => {
    if (!g.grupo) { const m = porClave(g.clave); return m && puedeVer(m) ? htmlEnlaceMenu(m, clave) : ""; }
    const hijos = g.hijos.map(porClave).filter((m) => m && puedeVer(m));
    if (!hijos.length) return "";
    if (hijos.length === 1) return htmlEnlaceMenu(hijos[0], clave);
    const abierto = hijos.some((m) => m.clave === clave);
    return `<div class="grupo-menu${abierto ? " con-actual" : ""}">
      <button type="button" class="grupo-boton" data-grupo="${g.grupo}" aria-expanded="${abierto}" aria-controls="grupo-${g.grupo}">
        ${icono(g.icono)}<span>${esc(g.titulo)}</span>${icono("bajar", { tam: 16, clase: "ico grupo-flecha" })}</button>
      <div class="grupo-hijos" id="grupo-${g.grupo}"${abierto ? "" : " hidden"}>${hijos.map((m) => htmlEnlaceMenu(m, clave)).join("")}</div></div>`;
  });
  // Pantallas que aún no están en ningún grupo: al final, sueltas (para no perderlas)
  const sueltas = MENU.filter((m) => !enGrupo.has(m.clave) && !MENU_GRUPOS.some((g) => g.clave === m.clave) && puedeVer(m))
    .map((m) => htmlEnlaceMenu(m, clave));
  return partes.join("") + sueltas.join("");
}
function htmlBarraInferior(clave) {
  const accesos = BARRA_INFERIOR.map(([k, t]) => [MENU.find((m) => m.clave === k), t]).filter(([m]) => m && puedeVer(m));
  return `<nav class="barra-inferior" aria-label="Accesos rápidos">${accesos.map(([m, t]) =>
    `<a href="#/${m.clave}"${m.clave === clave ? ' aria-current="page"' : ""}>${icono(m.clave, { tam: 22 })}<span>${esc(t)}</span></a>`).join("")}
    <button type="button" id="barra-mas" aria-controls="menu-secciones" aria-expanded="false">${icono("lineas", { tam: 22 })}<span>Más</span></button></nav>`;
}

function htmlPanel(clave) {
  const enlaces = htmlMenu(clave);
  const nombre = nombreUsuario();
  return `<div class="app">
    <aside class="lateral">
      <div class="cabeza-lateral">
        <div class="marca-lateral">${htmlLogo("logo-menu")}<span>${esc(nombreNegocio())}</span></div>
        <button type="button" class="menu-movil" id="menu-movil" aria-expanded="false" aria-controls="menu-secciones" aria-label="Abrir menú">
          <span class="actual">${esc((MENU.find((m) => m.clave === clave) || {}).titulo || "")}</span> ☰</button>
      </div>
      <nav aria-label="Secciones" id="menu-secciones">${enlaces}</nav>
      <div class="pie">
        <button id="perfil" class="usuario" title="Mi perfil: mi nombre, mi jornada y mi contraseña">${icono("usuarios", { tam: 18 })}<span class="usuario-nombre">${nombre ? esc(nombre) : "Escribe tu nombre"}</span>
          <span class="rol-usuario">${esc(esAdmin() ? "Administrador" : "Colaborador")}</span></button>
        <button id="salir" class="btn alt">Cerrar sesión</button>
        <p class="firma-producto">${esc(NOMBRE_PRODUCTO)}</p>
      </div>
    </aside>
    <div class="principal">
      <div class="barra">
        <input id="buscador" type="search" placeholder="Buscar mascota, dueño o teléfono… (Enter)" aria-label="Búsqueda general">
        ${htmlSelectorSede()}
        <div id="jornada" class="jornada-marcar" data-jornada aria-live="polite"></div>
        <span class="suave">${esc(fechaLarga())}</span>
      </div>
      ${htmlAvisoPausa()}
      <section id="pantalla" tabindex="-1"></section>
    </div>
    ${htmlBarraInferior(clave)}
  </div>`;
}

/* ---------- Dibujar la página ---------- */
function montarPantalla(clave) {
  const pantalla = PANTALLAS[clave];
  $("#pantalla").innerHTML = pantalla.html();
  if (pantalla.despues) {
    Promise.resolve(pantalla.despues()).catch((error) => {
      const caja = $("#pantalla");
      if (caja) caja.insertAdjacentHTML("beforeend", `<p class="mal">✖ ${esc(mensajeError(error))}</p>`);
    });
  }
}

function montarLogin() {
  const formulario = $("#form-login");
  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const boton = $("button[type=submit]", formulario);
    const caja = $("#error-login");
    caja.textContent = "";
    boton.disabled = true;
    boton.textContent = "Entrando…";
    try {
      const { error } = await db.auth.signInWithPassword({
        email: $("#correo").value.trim(),
        password: $("#clave").value,
      });
      if (error) throw error;
      // Si todo sale bien, onAuthStateChange vuelve a dibujar la página.
    } catch (error) {
      caja.textContent = mensajeError(error);
      boton.disabled = false;
      boton.textContent = "Entrar";
    }
  });
  $("#olvide").addEventListener("click", pedirRecuperacion);
  $("#crear-cuenta").addEventListener("click", pedirCrearCuenta);
  // Si el enlace del correo falló o venció, se avisa aquí.
  if (estado.recuperacion) {
    $("#error-login").textContent = estado.recuperacion.texto ||
      "El enlace para cambiar la contraseña no es válido o venció. Pide uno nuevo.";
    estado.recuperacion = null;
  }
  $("#correo").focus();
  // Llegó con el enlace de su invitación: se abre de una vez «Crear tu cuenta».
  if (estado.invitado) { const correo = estado.invitado; estado.invitado = null; pedirCrearCuenta(correo); }
}

// Empresa en pausa: todos (administrador y colaboradores) ven qué pasa. Solo pueden consultar.
function htmlAvisoPausa() {
  if (!estado.enPausa || estado.esDalu) return "";
  const empresa = nombreNegocio();
  return `<div class="aviso-pausa" role="status">
    <p>${icono("pausa", { tam: 18 })} <strong>${esc(empresa)} está en pausa.</strong> Puedes consultar tu información (agenda, clientes e historial),
    pero no puedes agendar, terminar ni cancelar citas, ni hacer cambios. Para reactivarla, comunícate con DALU.</p>
    <a class="btn chico" target="_blank" rel="noopener" href="${esc(enlaceDalu(`Hola, somos ${empresa}. Nuestra cuenta de ${NOMBRE_PRODUCTO} está en pausa y queremos reactivarla.`))}">Escribir a DALU</a>
  </div>`;
}

function montarPanel() {
  document.body.classList.toggle("solo-lectura", !!estado.enPausa && !estado.esDalu);
  $("#salir").addEventListener("click", async () => {
    await db.auth.signOut();
    location.hash = "#/hoy";
  });
  $("#perfil").addEventListener("click", pedirNombre);
  const selectorSede = $("#sede-actual");
  if (selectorSede) selectorSede.addEventListener("change", () => cambiarSede(selectorSede.value));
  // Celular: el menú se abre y se cierra con el botón ☰
  const lateral = $(".lateral"), botonMenuMovil = $("#menu-movil"), botonMas = $("#barra-mas");
  const abrirMenuMovil = () => {
    const abierto = lateral.classList.toggle("abierta");
    botonMenuMovil.setAttribute("aria-expanded", String(abierto));
    botonMenuMovil.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
    if (botonMas) botonMas.setAttribute("aria-expanded", String(abierto));
    if (abierto) window.scrollTo({ top: 0 });
  };
  botonMenuMovil.addEventListener("click", abrirMenuMovil);
  if (botonMas) botonMas.addEventListener("click", abrirMenuMovil);
  // Grupos del menú: se abre uno a la vez
  $$(".grupo-boton").forEach((b) => b.addEventListener("click", () => {
    const abrir = b.getAttribute("aria-expanded") !== "true";
    $$(".grupo-boton").forEach((otro) => {
      const si = otro === b && abrir;
      otro.setAttribute("aria-expanded", String(si));
      $("#" + otro.getAttribute("aria-controls")).hidden = !si;
    });
  }));
  $("#buscador").addEventListener("keydown", (evento) => {
    if (evento.key !== "Enter") return;
    estado.busqueda = evento.target.value.trim();
    if (claveActual() === "clientes") montarPantalla("clientes");
    else location.hash = "#/clientes";
  });
  if (typeof pintarJornada === "function") pintarJornada();
}

function pintar() {
  cerrarMenu();
  cerrarCalendario();
  cerrarDialogo();
  cerrarDialogo("dialogo-ficha");
  const raiz = $("#raiz");
  if (!configurado || !db) {
    raiz.innerHTML = htmlConfiguracion();
    return;
  }
  // Llegó desde el enlace del correo: primero se pide la contraseña nueva.
  if (estado.recuperacion && estado.recuperacion.modo === "nueva" && estado.sesion) {
    raiz.innerHTML = htmlNuevaClave();
    montarNuevaClave();
    return;
  }
  const clave = claveActual();
  const meta = MENU.find((m) => m.clave === clave);

  if (!estado.sesion) {
    if (meta.publica) {
      raiz.innerHTML = htmlPublico();
      montarPantalla(clave);
    } else {
      raiz.innerHTML = htmlLogin();
      montarLogin();
    }
    return;
  }
  // Usuario sin negocio: DALU puede seguir a "Negocios"; los demás ven un aviso.
  if (!estado.negocio && !estado.sinRoles) {
    if (estado.esDalu) {
      if (clave !== "negocios") history.replaceState(null, "", location.pathname + location.search + "#/negocios");
      raiz.innerHTML = htmlPanel("negocios");
      montarPanel();
      montarPantalla("negocios");
    } else {
      raiz.innerHTML = htmlSinNegocio();
      $("#salir").addEventListener("click", () => db.auth.signOut());
    }
    return;
  }
  // Colaborador sin sedes asignadas: no tiene agenda que ver.
  if (estado.conSedes && !estado.sede && !esAdmin()) {
    raiz.innerHTML = `<main class="login"><div class="tarjeta">
      <h1>Aún no tienes sede asignada</h1>
      <p>Tu usuario está en <strong>${esc(nombreNegocio())}</strong>, pero todavía no tiene ninguna sede.
      Pide al administrador que te asigne una en <strong>Usuarios</strong>.</p>
      <button id="salir" class="btn">Cerrar sesión</button></div></main>`;
    $("#salir").addEventListener("click", () => db.auth.signOut());
    return;
  }
  // Secciones solo para administrador (Reportes, Usuarios), DALU (Negocios) o fuera del plan
  if (!puedeVer(meta)) {
    history.replaceState(null, "", location.pathname + location.search + "#/hoy");
    raiz.innerHTML = htmlPanel("hoy");
    montarPanel();
    montarPantalla("hoy");
    aviso(meta.soloDalu ? "Esa sección es solo para DALU."
      : !moduloActivo(meta.modulo) ? "Esa sección no está incluida en tu plan."
        : "Esa sección es solo para el administrador.", true);
    return;
  }
  raiz.innerHTML = htmlPanel(clave);
  montarPanel();
  montarPantalla(clave);
  if (estado.otroNegocio) avisarOtroNegocio();
}

// Tiene sesión en un negocio y abrió el enlace de OTRO: la base solo le muestra su propio negocio
// (no hay forma de ver datos ajenos); aquí se le explica y se le ofrece cambiar de cuenta.
function avisarOtroNegocio() {
  const otro = estado.otroNegocio;
  estado.otroNegocio = null;
  abrirDialogo(`<div>
    <h2>Este enlace es de ${esc(otro.nombre)}</h2>
    <p>Entraste con una cuenta de <strong>${esc(nombreNegocio())}</strong>, así que solo puedes ver ${esc(nombreNegocio())}.
    Para entrar a ${esc(otro.nombre)}, cierra sesión e inicia con tu cuenta de ese negocio.</p>
    <div class="acciones">
      <button type="button" class="btn alt" id="on-seguir">Seguir en ${esc(nombreNegocio())}</button>
      <button type="button" class="btn" id="on-salir">Cerrar sesión</button>
    </div></div>`);
  const seguir = () => {
    try { history.replaceState(null, "", `/${estado.negocio.slug}${location.hash}`); } catch (error) { /* sin cambios */ }
    cerrarDialogo();
  };
  $("#on-seguir").addEventListener("click", seguir);
  $("#on-salir").addEventListener("click", async () => { cerrarDialogo(); await db.auth.signOut(); });
}

/* ---------- Invitaciones: mensaje para enviar por WhatsApp o correo ---------- */
function mensajeInvitacion(correo, negocio) {
  const base = negocio && negocio.slug ? enlacePublico(negocio.slug) : location.origin + "/";
  const enlace = `${base}#invitado=${encodeURIComponent(correo)}`;
  return `¡Hola! Te invité a ${negocio ? negocio.nombre : NOMBRE_PRODUCTO} en ${NOMBRE_PRODUCTO}.
1. Abre este enlace: ${enlace}
2. Escribe tu nombre y crea tu contraseña (tu correo ya aparece escrito).
3. ¡Listo! Entras de una vez.
Tu correo para entrar es: ${correo}`;
}
function abrirEnvioInvitacion(correo, negocio, titulo = "Envía la invitación", telefono = "") {
  const texto = mensajeInvitacion(correo, negocio);
  const tel = String(telefono || "").replace(/\D/g, "");
  const asunto = `Invitación a ${negocio ? negocio.nombre : NOMBRE_PRODUCTO} en ${NOMBRE_PRODUCTO}`;
  abrirDialogo(`<div>
    <h2>${esc(titulo)}</h2>
    <p class="suave">El sistema no envía correos solo: compártele este mensaje a <strong>${esc(correo)}</strong>.</p>
    <pre class="mensaje-invitacion">${esc(texto)}</pre>
    <div class="acciones envio-invitacion">
      <a class="btn wa" target="_blank" rel="noopener" href="${esc(tel ? enlaceWhatsApp(tel, texto) : `https://wa.me/?text=${encodeURIComponent(texto)}`)}">${tel ? `Enviar por WhatsApp al ${esc(tel)}` : "Enviar por WhatsApp (elige el contacto)"}</a>
      <a class="btn alt" href="mailto:${encodeURIComponent(correo)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}">Enviar por correo</a>
      <button type="button" class="btn alt" id="ei-copiar">Copiar mensaje</button>
      <button type="button" class="btn alt" id="ei-cerrar">Listo</button>
    </div></div>`);
  $("#ei-cerrar").addEventListener("click", () => cerrarDialogo());
  $("#ei-copiar").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(texto); aviso("Mensaje copiado."); } catch (error) { aviso("No se pudo copiar: selecciónalo y cópialo.", true); }
  });
}

/* ---------- Aviso de versión nueva ---------- */
// index.html carga los archivos con ?v=NÚMERO. Al publicar cambios se sube ese número;
// la página abierta lo revisa cada 5 minutos (y al volver a la pestaña) y ofrece recargar.
const VERSION_CARGADA = (() => {
  const script = document.querySelector('script[src*="app.js"]');
  const m = script && script.src.match(/[?&]v=([\w.-]+)/);
  return m ? m[1] : null;
})();
async function revisarVersionNueva() {
  if (!VERSION_CARGADA || document.hidden) return;
  try {
    const html = await fetch(`${location.origin}/index.html?buscar-version=${Date.now()}`, { cache: "no-store" }).then((r) => r.text());
    const m = html.match(/app\.js\?v=([\w.-]+)/);
    if (m && m[1] !== VERSION_CARGADA) {
      aviso("Hay una versión nueva del sistema.", false, { texto: "Recargar", alHacer: () => location.reload() });
    }
  } catch (error) { /* sin internet: se revisa en la próxima vuelta */ }
}

// Rol y negocio de quien entró (o del visitante), su logo y el título de la pestaña.
async function prepararNegocio() {
  estado.otroNegocio = null;
  if (estado.sesion) {
    await cargarRol();
    await cargarSedes();
    const pedido = negocioPedido();
    if (pedido && estado.negocio && estado.negocio.slug && pedido !== estado.negocio.slug) {
      let nombre = pedido;
      try {
        const { data } = await db.from("negocios").select("nombre").eq("slug", pedido).maybeSingle();
        if (data) nombre = data.nombre;
      } catch (error) { /* se muestra la dirección corta */ }
      estado.otroNegocio = { slug: pedido, nombre };
    } else if (pedido) {
      direccionBonita(pedido);
    }
  } else { estado.rol = null; estado.esDalu = false; await cargarNegocioVisitante(); }
  // El logo se busca antes de dibujar (máximo 2,5 segundos de espera).
  await Promise.race([cargarLogo(), new Promise((resolver) => setTimeout(resolver, 2500))]);
  document.title = estado.negocio ? `${nombreNegocio()} · ${NOMBRE_PRODUCTO}` : NOMBRE_PRODUCTO;
}

/* ---------- Arranque (se llama desde index.html al final) ---------- */
async function iniciar() {
  document.title = NOMBRE_PRODUCTO;
  vigilarFechas();
  if (configurado && db) {
    try {
      const { data } = await db.auth.getSession();
      estado.sesion = data.session;
      estado.usuarioId = data.session ? data.session.user.id : null;
      await prepararNegocio();
    } catch (error) {
      aviso(mensajeError(error), true);
    }
    // Se limpia el enlace del correo de la barra de direcciones (ya lo leyó Supabase).
    if (RECUPERACION || INVITADO) history.replaceState(null, "", location.pathname + location.search + "#/hoy");
    if (estado.sesion && RECUPERACION && RECUPERACION.modo === "error") estado.recuperacion = null; // ya tiene sesión: nada que avisar
    db.auth.onAuthStateChange((evento, sesion) => {
      const nuevoId = sesion ? sesion.user.id : null;
      estado.sesion = sesion;
      if (evento === "PASSWORD_RECOVERY") {
        estado.recuperacion = { modo: "nueva" };
        estado.usuarioId = nuevoId;
        setTimeout(async () => { await prepararNegocio(); pintar(); }, 0);
        return;
      }
      // Solo se vuelve a dibujar si entró o salió alguien (no al renovar el token).
      if (nuevoId !== estado.usuarioId) {
        estado.usuarioId = nuevoId;
        setTimeout(async () => { await prepararNegocio(); pintar(); }, 0);
      }
    });
  }
  window.addEventListener("hashchange", pintar);
  pintar();
  if (RECUPERACION && RECUPERACION.modo === "confirmado" && estado.sesion) {
    setTimeout(() => aviso(`¡Listo! Tu correo quedó confirmado. Te damos la bienvenida a ${nombreNegocio()}.`), 300);
  }
  setInterval(revisarVersionNueva, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) revisarVersionNueva(); });
}