"use strict";

/* =====================================================================
   SEDES (solo administrador): las sedes de la empresa.
   - Clientes, mascotas e historial son de toda la empresa.
   - La agenda es de cada sede, y cada sede tiene sus propios precios (Catálogos).
   - El plan define cuántas sedes activas se pueden tener (lo hace cumplir la base).
   ===================================================================== */

async function cargarSedesPantalla() {
  const caja = $("#sd-lista");
  if (!caja) return;
  try {
    const sedes = await q(db.from("sedes").select("id,nombre,activo,creado_en").eq("negocio_id", estado.negocio.id).order("id"));
    if (!$("#sd-lista")) return;
    const activas = sedes.filter((x) => x.activo).length;
    const max = estado.plan ? estado.plan.max_sedes : null;
    // Uso del plan: texto y barra (1 de 5 sedes)
    $("#sd-plan").innerHTML = max
      ? `<span>Tu plan <strong>${esc(estado.plan.nombre)}</strong> permite <strong>${max}</strong> ${max === 1 ? "sede" : "sedes"} activas. Tienes <strong>${activas}</strong>.</span>
         <span class="uso-barra" role="img" aria-label="${activas} de ${max} sedes"><span style="width:${Math.min(100, Math.round((activas / max) * 100))}%"></span></span>`
      : `<span>Tienes <strong>${activas}</strong> ${activas === 1 ? "sede activa" : "sedes activas"}.</span>`;
    const lleno = max !== null && activas >= max;
    $("#form-sede button[type=submit]").disabled = lleno;
    $("#sd-nombre").disabled = lleno;
    $("#sd-lleno").hidden = !lleno;
    $("#sd-quedan").textContent = max !== null && !lleno ? `Te ${max - activas === 1 ? "queda 1" : `quedan ${max - activas}`} en tu plan.` : "";
    if (lleno) pintarAvisoLimite($("#sd-lleno"), "max_sedes", "sedes");

    // Datos de cada sede: personas asignadas y citas del mes (si fallan, la tarjeta sale sin ellos)
    const mes = hoyISO().slice(0, 8) + "01";
    let asignaciones = [], citasMes = {};
    try { asignaciones = await q(db.from("usuarios_sedes").select("usuario_id,sede_id")); } catch (error) { /* sin datos */ }
    try {
      const cuentas = await Promise.all(sedes.map((x) => contar(db.from("agenda").select("id", { count: "exact", head: true })
        .eq("sede_id", x.id).neq("estado", "cancelada").gte("fecha_hora", inicioDiaBogota(mes)))));
      sedes.forEach((x, k) => { citasMes[x.id] = cuentas[k]; });
    } catch (error) { citasMes = {}; }
    if (!$("#sd-lista")) return;
    const personas = (id) => asignaciones.filter((a) => a.sede_id === id).length;
    const numero = (n, uno, varios) => `<span><strong>${n}</strong> ${n === 1 ? uno : varios}`;

    caja.innerHTML = `<div id="tabla-sedes" class="sedes-tarjetas">${sedes.map((x) => `<article class="sede-tarjeta${x.activo ? "" : " pausada"}" data-id="${x.id}">
        <div class="sede-cabeza">${icono("tienda", { tam: 22 })}
          <input data-campo="nombre" value="${esc(x.nombre)}" aria-label="Nombre de la sede" title="Toca para cambiar el nombre">
          ${x.activo ? '<span class="etiqueta ok">Activa</span>' : '<span class="etiqueta gris">Pausada</span>'}
          ${botonMenu(x.id, `Más acciones de ${x.nombre}`)}</div>
        <div class="sede-datos">${numero(personas(x.id), "persona", "personas")}</span>${x.id in citasMes ? `${numero(citasMes[x.id], "cita", "citas")} este mes</span>` : ""}</div>
      </article>`).join("")}</div>`;
    $("#tabla-sedes").addEventListener("change", async (evento) => {
      const entrada = evento.target;
      const fila = entrada.closest("[data-id]");
      if (!fila) return;
      const nombre = entrada.value.trim();
      if (!nombre) { aviso("El nombre no puede quedar vacío.", true); return cargarSedesPantalla(); }
      try {
        const filas = await q(db.from("sedes").update({ nombre }).eq("id", Number(fila.dataset.id)).select("id"));
        if (!filas.length) throw new Error("permission denied");
        aviso("Guardado.");
        await cargarSedes();
      } catch (error) {
        aviso(mensajeError(error), true);
        cargarSedesPantalla();
      }
    });
    // ⋯ de cada sede: cambiar nombre, pausar o activar (debe quedar al menos una activa)
    $$("[data-menu]", caja).forEach((b) => b.addEventListener("click", () => {
      const sede = sedes.find((x) => x.id === Number(b.dataset.menu));
      const opciones = [{ texto: "Cambiar nombre", alHacer: () => { const e = $(`[data-id="${sede.id}"] [data-campo="nombre"]`); e.focus(); e.select(); } }];
      if (sede.activo && activas === 1) opciones.push({ texto: "Pausar (debe quedar al menos una sede activa)", alHacer: () => aviso("Debe quedar al menos una sede activa.", true) });
      else opciones.push({ texto: sede.activo ? "Pausar sede" : "Activar sede", peligro: sede.activo, alHacer: () => cambiarActivoSede(sede) });
      abrirMenu(b, opciones);
    }));
  } catch (error) {
    mostrarError(caja, error);
  }
}

async function cambiarActivoSede(sede) {
  const pausar = sede.activo;
  if (!(await confirmar({
    titulo: pausar ? `¿Pausar ${sede.nombre}?` : `¿Activar ${sede.nombre}?`,
    texto: pausar
      ? "Su agenda deja de aparecer para agendar. Sus citas y servicios no se borran y siguen en el historial."
      : "Vuelve a aparecer para agendar.",
    boton: pausar ? "Sí, pausar" : "Sí, activar",
  }))) return;
  try {
    const filas = await q(db.from("sedes").update({ activo: !pausar }).eq("id", sede.id).select("id"));
    if (!filas.length) throw new Error("permission denied");
    aviso(`${sede.nombre} quedó ${pausar ? "pausada" : "activa"}.`);
    await cargarSedes();
    montarPantalla("sedes");
  } catch (error) {
    aviso(mensajeError(error), true);
  }
}

async function agregarSede(evento) {
  evento.preventDefault();
  const error = $("#sd-error");
  error.textContent = "";
  const nombre = $("#sd-nombre").value.trim();
  if (!nombre) return;
  try {
    await q(db.from("sedes").insert({ nombre }));
    aviso(`${nombre} quedó creada con los precios de tu primera sede. Ajústalos en Catálogos.`);
    await cargarSedes();
    montarPantalla("sedes");
  } catch (fallo) {
    error.textContent = mensajeError(fallo);
  }
}

PANTALLAS.sedes = {
  // Cada sede es una tarjeta (nombre editable, estado, personas y citas del mes; pausar en ⋯).
  // Al final, la tarjeta para agregar otra sede; el uso del plan se ve como barra.
  html: () => `<div class="titulo-con-accion">
      <div><h1>Sedes</h1>
      <p class="suave">Clientes, mascotas e historial son de toda la empresa. La <strong>agenda</strong> y los <strong>precios</strong> son de cada sede.
      Asigna a tus colaboradores sus sedes en <strong>Usuarios</strong>.</p></div>
      <button type="button" class="btn" id="sd-nueva">${icono("mas", { tam: 18 })} Nueva sede</button>
    </div>
    <p id="sd-plan" class="uso-plan"></p>
    <div id="sd-lista"><p class="suave">Cargando…</p></div>
    <form id="form-sede" class="sede-nueva">
      <h2>${icono("mas", { tam: 20 })} Agregar otra sede</h2>
      <label for="sd-nombre">Nombre de la sede</label>
      <div class="fila-campo"><input id="sd-nombre" maxlength="60" required placeholder="Sede Norte">
        <button class="btn" type="submit">Agregar sede</button></div>
      <p id="sd-quedan" class="suave"></p>
      <p id="sd-error" class="error" role="alert"></p>
      <p id="sd-lleno" class="aviso-fijo" hidden>Llegaste al máximo de sedes de tu plan. Para agregar más, cambia de plan con DALU.</p>
    </form>`,
  despues: () => {
    $("#form-sede").addEventListener("submit", agregarSede);
    $("#sd-nueva").addEventListener("click", () => { const c = $("#sd-nombre"); c.scrollIntoView({ block: "center" }); c.focus(); });
    return cargarSedesPantalla();
  },
};
