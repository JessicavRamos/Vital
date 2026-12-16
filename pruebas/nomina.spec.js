// Nómina y turnos (NOM-01 a NOM-16) en la interfaz. La lógica de plata se prueba en la base (bd_nomina.py);
// aquí se prueba que cada pantalla muestre, pida y envíe lo correcto.
const { test, expect } = require("@playwright/test");
const { preparar, ir } = require("./ayuda");

test.use({ geolocation: { latitude: 4.6537, longitude: -74.0836 }, permissions: ["geolocation"] });
const aviso = (page) => page.locator("#aviso");
const llamadas = (page, nombre) => page.evaluate((n) => window.__log.filter((x) => x[0] === "rpc" && x[1] === n).map((x) => x[2]), nombre);

test.describe("Marcar llegada y salida", () => {
  test("NOM-01/02/14: un toque registra la llegada (con sede y ubicación); luego aparece Registrar salida", async ({ page }) => {
    const errores = await preparar(page);
    await ir(page, "hoy");
    await page.getByRole("button", { name: "Registrar llegada" }).click();
    await expect(aviso(page)).toHaveText(/^Hora de llegada registrada a las \d{1,2}:\d{2}\s?[ap]\.\s?m\.$/);
    await expect(page.getByRole("button", { name: "Registrar llegada" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Registrar salida" })).toBeVisible();
    await expect(page.locator("#jornada")).not.toContainText(/a\. m\.|p\. m\./); // no se muestran horas
    const [llegada] = await llamadas(page, "marcar_llegada");
    expect(llegada.p_sede_id).toBe(1);
    expect(llegada.p_ubicacion.lat).toBeCloseTo(4.6537, 3);
    await page.getByRole("button", { name: "Registrar salida" }).click();
    await expect(aviso(page)).toHaveText(/^Hora de salida registrada a las \d{1,2}:\d{2}\s?[ap]\.\s?m\.$/);
    await expect(page.locator("#jornada button")).toHaveCount(0);
    await expect(page.locator("#jornada")).toHaveText("");
    // El aviso se va solo
    await expect(aviso(page)).not.toHaveClass(/visible/, { timeout: 6000 });
    expect(errores.filter((e) => !/net::|Failed to load/.test(e))).toEqual([]);
  });

  test("NOM-01: también se registra desde el perfil, y arriba se actualiza", async ({ page }) => {
    await preparar(page);
    await ir(page, "agenda");
    await page.locator("#perfil").click();
    const perfil = page.locator(".perfil-jornada");
    await expect(perfil).toContainText("Mi jornada de hoy");
    await perfil.getByRole("button", { name: "Registrar llegada" }).click();
    await expect(aviso(page)).toHaveText(/^Hora de llegada registrada a las \d{1,2}:\d{2}\s?[ap]\.\s?m\.$/);
    await expect(perfil.getByRole("button", { name: "Registrar salida" })).toBeVisible();
    await expect(page.locator("#jornada").getByRole("button", { name: "Registrar salida" })).toBeAttached();
    await perfil.getByRole("button", { name: "Registrar salida" }).click();
    await expect(perfil).toContainText("Ya registraste tu llegada y tu salida de hoy.");
  });

  test("si ya registró llegada, ofrece la salida (también al recargar)", async ({ page }) => {
    await preparar(page);
    await ir(page, "agenda", "yamarque");
    await expect(page.getByRole("button", { name: "Registrar salida" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Registrar llegada" })).toHaveCount(0);
  });

  test("los mensajes de la base se muestran tal cual (no el genérico)", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "yamarque");
    const texto = await page.evaluate(async () => { const { error } = await db.rpc("marcar_llegada", { p_sede_id: 1 }); return mensajeError(error); });
    expect(texto).toBe("Ya marcaste tu llegada hoy.");
    // Un error técnico NO se muestra tal cual
    const tecnico = await page.evaluate(() => mensajeError({ code: "P0001", message: "relation foo does not exist" }));
    expect(tecnico).not.toContain("relation");
  });

  test("NOM-13: el colaborador marca, pero no ve Nómina ni recibe datos de nómina", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "empleado");
    await expect(page.getByRole("button", { name: "Registrar llegada" })).toBeVisible();
    await expect(page.locator('.lateral a[href="#/nomina"]')).toHaveCount(0);
    const rpcs = await page.evaluate(() => window.__log.filter((x) => x[0] === "rpc").map((x) => x[1]));
    expect(rpcs.filter((n) => /nomina|liquidacion|marcaciones|pago|ajuste/.test(n))).toEqual([]);
    const lecturas = await page.evaluate(() => (window.__lecturas || []).filter((x) => /turnos|marcaciones|nomina/.test(x.t)));
    expect(lecturas.every((x) => x.filas === 0)).toBe(true);
  });

  test("sin la nómina en la base (SQL sin correr) todo sigue funcionando y no aparece el botón", async ({ page }) => {
    const errores = await preparar(page);
    await ir(page, "hoy", "sinnomina");
    await expect(page.locator("#h-citas")).toContainText("Luna");
    await expect(page.locator("#jornada button")).toHaveCount(0);
    expect(errores.filter((e) => !/net::|Failed to load/.test(e))).toEqual([]);
  });

  test("plan sin el módulo: ni botón ni menú", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "sinnominaplan");
    await expect(page.locator("#jornada button")).toHaveCount(0);
    await expect(page.locator('.lateral a[href="#/nomina"]')).toHaveCount(0);
  });

  test("empresa en pausa: no se puede marcar", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "pausa");
    await expect(page.locator("#jornada button")).toHaveCount(0);
  });
});

test.describe("Liquidación de la quincena", () => {
  test("NOM-08/15: cada persona con sus turnos por sede, total y descuento sugerido aparte", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    const andres = page.locator('.liquidacion', { hasText: "Andrés" });
    await expect(andres).toContainText("Sede principal · Mañana × 2");
    await expect(andres).toContainText("Sede principal · Doble × 1");
    await expect(andres.locator(".liq-total")).toContainText("$146.000");
    await expect(andres).toContainText("Descuento sugerido (llegadas tarde y salidas antes): $1.000");
    await expect(andres.locator(".liq-con-descuento")).toHaveText("Descontando llegadas tarde y salidas antes ($1.000): $145.000");
    await expect(page.locator('.liquidacion', { hasText: "Jessica" }).locator(".liq-con-descuento")).toHaveCount(0);
    await expect(page.locator("#nm-resumen")).toContainText("2 personas en esta quincena, por $184.000");
  });

  test("v27: salir antes se descuenta proporcional y sin gracia; cada parte con su valor", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina", "salioantes");
    const jessica = page.locator(".liquidacion", { hasText: "Jessica" });
    // 90 de 405 minutos de un Tarde de $38.000 = $8.400; 15 min tarde = 1 bloque de $500
    await expect(jessica).toContainText("Descuento sugerido (llegadas tarde y salidas antes): $8.900");
    await jessica.locator(".liq-descuento summary").click();
    await expect(jessica.locator(".liq-descuento li").first()).toContainText("salió 1 hora y media antes ($8.400)");
    await expect(jessica.locator(".liq-descuento li").nth(1)).toContainText("llegó 15 minutos tarde ($500)");
  });

  test("v26: cada persona muestra sus días con turno y valor", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    const dias = page.locator('.liquidacion', { hasText: "Andrés" }).locator(".liq-dias");
    // Siempre cerrado; cuenta jornadas: Mañana 1 + Doble 2 + Mañana 1 = 4
    await expect(dias).not.toHaveAttribute("open", "");
    await expect(dias.locator("summary")).toHaveText("Jornadas trabajadas (4)");
    await dias.locator("summary").click();
    const filas = dias.locator(".dia-fila");
    await expect(filas).toHaveCount(3);
    const [d1, d2] = await page.evaluate(() => { const q = quincenaDe(hoyISO()); return [q.inicio, sumarDias(q.inicio, 1)].map((f) => { const t = diaNomina(f); return t.charAt(0).toUpperCase() + t.slice(1); }); });
    await expect(filas.nth(0).locator(".dia-fecha")).toHaveText(d1);
    await expect(filas.nth(0).locator(".turno-pill.manana")).toHaveText("Mañana");
    await expect(filas.nth(0).locator(".dia-horas")).toContainText(/Entrada 8:00\sa\.\s?m\. · Salida 2:15\sp\.\s?m\./);
    await expect(filas.nth(0).locator(".dia-valor")).toHaveText("$38.000");
    await expect(filas.nth(1).locator(".dia-fecha")).toHaveText(d2);
    await expect(filas.nth(1).locator(".turno-pill.doble")).toHaveText("Doble");
    await expect(filas.nth(1).locator(".dia-valor")).toHaveText("$70.000");
    await expect(filas.nth(2).locator(".dia-horas")).toContainText("25 minutos tarde");
  });

  test("v26: quincena como Q1/Q2 del mes; abre la actual y se vuelve a ella con un botón", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    const [nombre, rango] = await page.evaluate(() => { const q = quincenaDe(hoyISO()); return [nombreQuincena(q), `del ${Number(q.inicio.slice(8))} al ${Number(q.fin.slice(8))}`]; });
    expect(nombre).toMatch(new RegExp(`^Q${Number((await page.evaluate(() => hoyISO())).slice(8)) <= 15 ? 1 : 2} `));
    await expect(page.locator("#nm-quincena option:checked")).toContainText(`${nombre} · ${rango} · actual`);
    await expect(page.locator('[data-quincena-actual]')).toHaveCount(0);
    const qAnterior = await page.evaluate(() => quincenaAnterior(quincenaDe(hoyISO())).inicio);
    await page.selectOption("#nm-quincena", qAnterior);
    await page.getByRole("button", { name: "Ir a la actual" }).click();
    await expect(page.locator("#nm-quincena option:checked")).toContainText("actual");
  });

  test("v26: fechas de nómina como 'miércoles 16 diciembre'", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    expect(await page.evaluate(() => ["2026-12-16", "2026-11-30", "2027-01-04"].map(diaNomina))).toEqual(["miércoles 16 diciembre", "lunes 30 noviembre", "lunes 4 enero"]);
  });

  test("v26: nombres de quincena", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    const nombres = await page.evaluate(() => ["2026-12-10", "2026-12-15", "2026-12-16", "2027-01-01", "2027-01-31"].map((f) => nombreQuincena(quincenaDe(f))));
    expect(nombres).toEqual(["Q1 diciembre 2026", "Q1 diciembre 2026", "Q2 diciembre 2026", "Q1 enero 2027", "Q2 enero 2027"]);
  });

  test("NOM-09: 'Ya le pagamos' con medio y descuento; queda pagada y congelada", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    const andres = page.locator('.liquidacion', { hasText: "Andrés" });
    await andres.getByRole("button", { name: "Ya le pagamos" }).click();
    await page.selectOption("#pg-medio", "nequi");
    await page.check("#pg-descuento");
    await expect(page.locator("#pg-total")).toHaveText("$145.000");
    await page.getByRole("button", { name: "Confirmar pago" }).click();
    await expect(aviso(page)).toContainText("Pago de $145.000 guardado.");
    await expect(andres).toContainText("Pagada");
    await expect(andres).toContainText("Nequi");
    await expect(andres.getByRole("button", { name: "Ya le pagamos" })).toHaveCount(0);
    const [pago] = await llamadas(page, "pagar_quincena");
    expect(pago).toMatchObject({ p_usuario: "u2", p_medio: "nequi", p_aplicar_descuento: true });
  });

  test("NOM-16: ajuste manual con nota obligatoria suma al total", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    const jessica = page.locator('.liquidacion', { hasText: "Jessica" });
    await jessica.getByRole("button", { name: "Ajuste" }).click();
    await page.fill("#aj-valor", "20000");
    await page.fill("#aj-nota", "x");
    await page.getByRole("button", { name: "Guardar ajuste" }).click();
    await expect(page.locator("#aj-error")).toContainText("nota");
    await page.fill("#aj-nota", "Bono de diciembre");
    await page.getByRole("button", { name: "Guardar ajuste" }).click();
    await expect(aviso(page)).toContainText("Ajuste guardado.");
    await expect(jessica).toContainText("Bono de diciembre");
    await expect(jessica.locator(".liq-total")).toContainText("$58.000");
    // Restar
    await jessica.getByRole("button", { name: "Ajuste" }).click();
    await page.selectOption("#aj-tipo", "-1");
    await page.fill("#aj-valor", "8000");
    await page.fill("#aj-nota", "Préstamo");
    await page.getByRole("button", { name: "Guardar ajuste" }).click();
    await expect(jessica.locator(".liq-total")).toContainText("$50.000");
  });

  test("NOM-06/09: con un día sin salida no deja pagar; al completarlo, sí", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina", "sinsalida");
    await expect(page.locator("#nm-alertas")).toContainText("no marcó salida");
    // Fechas de las alertas como "Lunes 16 diciembre"
    await expect(page.locator("#nm-alertas li").first()).toContainText(/^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d{1,2} (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) · /);
    const qAnterior = await page.evaluate(() => quincenaAnterior(quincenaDe(hoyISO())).inicio);
    await page.selectOption("#nm-quincena", qAnterior);
    const andres = page.locator('.liquidacion', { hasText: "Andrés" });
    await expect(andres).toContainText("1 día sin salida");
    await expect(andres.locator(".liq-dias summary")).toContainText("· 1 por revisar");
    await expect(andres.getByRole("button", { name: "Ya le pagamos" })).toBeDisabled();
    await page.locator("#nm-alertas").getByRole("button", { name: "Completar" }).click();
    await page.fill("#co-salida", "14:15");
    await page.getByRole("button", { name: "Guardar corrección" }).click(); // sin motivo: el navegador no deja enviar
    expect(await llamadas(page, "corregir_marcacion")).toEqual([]);
    await page.fill("#co-motivo", "Olvidó marcar la salida");
    await page.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(aviso(page)).toContainText("Corrección guardada");
    await expect(page.locator("#nm-alertas")).not.toContainText("no marcó salida");
  });
});

test.describe("Turnos incompletos (menos de la mitad del turno)", () => {
  test("no se pagan hasta revisarlos; al revisarlos, sí", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina", "incompleto");
    await expect(page.locator("#nm-alertas")).toContainText("menos de la mitad del turno Mañana");
    const qAnterior = await page.evaluate(() => quincenaAnterior(quincenaDe(hoyISO())).inicio);
    await page.selectOption("#nm-quincena", qAnterior);
    const andres = page.locator(".liquidacion", { hasText: "Andrés" });
    await expect(andres).toContainText("1 turno incompleto");
    await expect(andres.getByRole("button", { name: "Ya le pagamos" })).toBeDisabled();
    await page.locator("#nm-alertas").getByRole("button", { name: "Revisar" }).click();
    await page.fill("#co-motivo", "Revisado: se paga completo");
    await page.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(page.locator("#nm-alertas")).not.toContainText("menos de la mitad");
  });

  test("Hoy avisa los turnos incompletos al administrador", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "incompleto");
    await expect(page.locator("#h-nomina")).toContainText("1 turno incompleto");
  });
});

test.describe("Calendario, marcaciones, historial y turnos", () => {
  test("NOM-07: calendario del mes con quién cubrió cada turno y filtro por persona", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    await page.getByRole("tab", { name: "Calendario" }).click();
    const mes = await page.evaluate(() => quincenaDe(hoyISO()).inicio.slice(0, 7));
    await page.selectOption("#nm-mes", mes);
    await expect(page.locator(".cal-turno", { hasText: "Andrés" }).first()).toBeVisible();
    await expect(page.locator(".cal-turno", { hasText: "Doble" })).toHaveCount(1);
    await page.selectOption("#nm-cal-persona", "u1");
    await expect(page.locator(".cal-turno", { hasText: "Andrés" })).toHaveCount(0);
    await expect(page.locator(".cal-turno", { hasText: "Jessica" })).toHaveCount(1);
  });

  test("NOM-05: corregir horas recalcula el turno y queda en el registro de cambios", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    await page.getByRole("tab", { name: "Marcaciones" }).click();
    const fila = page.locator("#nm-marcaciones tbody tr", { hasText: "Jessica" }).first();
    await expect(fila).toContainText("Tarde");
    await fila.getByRole("button", { name: /Corregir/ }).click();
    await page.fill("#co-llegada", "09:00");
    await page.fill("#co-salida", "21:00");
    await page.fill("#co-motivo", "Hizo doble y marcó tarde");
    await page.getByRole("button", { name: "Guardar corrección" }).click();
    await expect(aviso(page)).toContainText("Corrección guardada");
    const corregida = page.locator("#nm-marcaciones tbody tr", { hasText: "Jessica" }).first();
    await expect(corregida).toContainText("Doble");
    await expect(corregida).toContainText("Corregida");
    await corregida.getByRole("button", { name: /Corregir/ }).click();
    await expect(page.locator(".historial-cambios")).toContainText("Hizo doble y marcó tarde");
    const [c] = await llamadas(page, "corregir_marcacion");
    expect(c.p_llegada).toMatch(/T14:00:00\.000Z$/); // 9:00 a. m. en Bogotá
  });

  test("agregar un día olvidado", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    await page.getByRole("tab", { name: "Marcaciones" }).click();
    await page.getByRole("button", { name: "Agregar día olvidado" }).click();
    await page.selectOption("#am-persona", "u1");
    await page.fill("#am-llegada", "08:00");
    await page.fill("#am-salida", "14:15");
    await page.fill("#am-motivo", "No tenía celular");
    await page.getByRole("button", { name: "Agregar", exact: true }).click();
    await expect(aviso(page)).toContainText("Día agregado.");
    const [a] = await llamadas(page, "agregar_marcacion");
    expect(a).toMatchObject({ p_usuario: "u1", p_sede_id: 1, p_motivo: "No tenía celular" });
  });

  test("NOM-11: historial de pagos con detalle y filtros", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    await page.getByRole("tab", { name: "Historial" }).click();
    await expect(page.locator("#nm-historial")).toContainText("1 pago por $38.000");
    await page.locator("#nm-historial summary").first().click();
    await expect(page.locator(".hp-detalle")).toContainText("Sede principal · Mañana × 1");
    await expect(page.locator(".hp-detalle")).toContainText("Nequi");
    await page.selectOption("#nm-h-persona", "u1");
    await expect(page.locator("#nm-historial")).toContainText("No hay pagos");
  });

  test("NOM-03/10: turnos con valor vigente; nuevo valor desde una fecha; reglas de la empresa", async ({ page }) => {
    await preparar(page);
    await ir(page, "nomina");
    await page.getByRole("tab", { name: "Turnos y valores" }).click();
    const manana = page.locator(".tabla-turnos tr", { hasText: "Mañana" }).first();
    await expect(manana).toContainText("08:00 a 14:15");
    await expect(manana).toContainText("$38.000");
    await expect(page.locator(".tabla-turnos tr", { hasText: "Doble" }).first()).toContainText("$70.000");
    await manana.getByRole("button", { name: "Nuevo valor" }).click();
    await page.fill("#vl-valor", "40000");
    await page.evaluate(() => elegirFecha(document.querySelector("#vl-desde"), sumarDias(hoyISO(), 5)));
    await page.getByRole("button", { name: "Guardar valor" }).click();
    await expect(aviso(page)).toContainText("Nuevo valor de Mañana");
    await expect(page.locator(".tabla-turnos tr", { hasText: "Mañana" }).first()).toContainText("$40.000 desde");
    await page.fill("#rg-corte-salida", "10:00");
    await page.getByRole("button", { name: "Guardar reglas" }).click();
    await expect(page.locator("#rg-error")).toContainText("después del corte de llegada");
    await page.fill("#rg-corte-salida", "17:00");
    await page.getByRole("button", { name: "Guardar reglas" }).click();
    await expect(aviso(page)).toContainText("Reglas guardadas");
    expect(await page.evaluate(() => window.__T.nomina_config[0].corte_salida)).toBe("17:00");
  });
});

test.describe("Avisos en Hoy para el administrador", () => {
  test("NOM-12: quincena por pagar aparece en Hoy con cuánto pagarle a cada uno", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "diadepago");
    await expect(page.locator("#h-nomina")).toContainText(/día de pago|pendiente el pago/);
    await expect(page.locator("#h-nomina")).toContainText("Andrés $38.000");
    await expect(page.locator("#h-nomina")).toContainText("Jessica $38.000");
    // "Ver liquidación" abre la quincena por pagar (la anterior), aunque la actual sea otra
    const anterior = await page.evaluate(() => { const q = quincenaAnterior(quincenaDe(hoyISO())); return [q.inicio, nombreQuincena(q)]; });
    await expect(page.locator("#h-nomina")).toContainText(anterior[1]);
    await page.locator("#h-nomina").getByRole("link", { name: "Ver liquidación" }).click();
    await expect(page.locator("#nm-quincena")).toHaveValue(anterior[0]);
  });

  test("NOM-06: días sin salida aparecen en Hoy y llevan a Marcaciones", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "sinsalida");
    await expect(page.locator("#h-nomina")).toContainText("1 día sin salida");
    await page.locator("#h-nomina").getByRole("link", { name: "Completar" }).click();
    await expect(page.getByRole("tab", { name: "Marcaciones" })).toHaveAttribute("aria-selected", "true");
  });

  test("el colaborador no ve avisos de nómina en Hoy", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "empleado&sinsalida&diadepago");
    await expect(page.locator("#h-nomina")).toBeEmpty();
  });
});
