// Cumpleaños (v25): lista "Cumpleaños esta semana" en Hoy, felicitar por WhatsApp, insignia en la ficha y mensaje en Catálogos.
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir } = require("./ayuda");
const aviso = (page) => page.locator("#aviso");

test.describe("Cumpleaños esta semana", () => {
  test("Hoy muestra solo los de esta semana, en orden, con su edad", async ({ page }) => {
    const problemas = await preparar(page);
    await ir(page, "hoy", "cumples");
    const caja = page.locator("#h-cumples");
    await expect(caja).toBeVisible();
    await expect(caja.locator("h2")).toContainText("Cumpleaños esta semana (2)");
    const items = caja.locator(".cumple-item");
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toContainText("Luna");
    await expect(items.nth(0)).toContainText("¡Hoy! Cumple 3 años hoy. De Ana.");
    await expect(items.nth(1)).toContainText("Simba");
    await expect(items.nth(1)).toContainText("Cumple 1 año el ");
    await expect(caja).not.toContainText("Rocky"); // cumple en 10 días
    expect(propios(problemas)).toEqual([]);
  });

  test("sin cumpleaños esta semana no aparece la sección", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy");
    await expect(page.locator("#h-pendientes")).toContainText("Luna");
    await expect(page.locator("#h-cumples")).toBeHidden();
  });

  test("base sin v25: Hoy funciona igual y no hay sección ni pestaña Mensajes", async ({ page }) => {
    const problemas = await preparar(page);
    await ir(page, "hoy", "cumples&sinv25");
    await expect(page.locator("#h-pendientes")).toContainText("Luna");
    await expect(page.locator("#h-cumples")).toBeHidden();
    await ir(page, "catalogos", "sinv25");
    await expect(page.locator('[data-pestana="mensajes"]')).toHaveCount(0);
    expect(propios(problemas)).toEqual([]);
  });

  test("felicitar abre WhatsApp con el mensaje, la saca de la lista y se puede deshacer", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await preparar(page);
    await ir(page, "hoy", "cumples");
    const caja = page.locator("#h-cumples");
    const [chat] = await Promise.all([
      context.waitForEvent("page"),
      caja.getByRole("button", { name: "Felicitar a Luna por WhatsApp" }).click(),
    ]);
    const enlace = decodeURIComponent(chat.url());
    expect(enlace).toContain("wa.me/573001234567");
    expect(enlace).toContain("¡Hola, Ana!");
    expect(enlace).toContain("Luna cumple 3 años hoy");
    expect(enlace).toContain("Pet Garden");
    expect(enlace).not.toMatch(/\p{Extended_Pictographic}/u); // los mensajes de WhatsApp van sin emojis (v5)
    await expect(aviso(page)).toContainText("Felicitaste a Luna: salió de la lista de cumpleaños.");
    await expect(caja.locator(".cumple-item")).toHaveCount(1);
    await expect(caja.locator("h2")).toContainText("(1)");
    await expect(caja).toContainText("Ver los ya felicitados (1)");
    await page.locator("#aviso").getByRole("button", { name: "Deshacer" }).click();
    await expect(caja.locator(".cumple-item")).toHaveCount(2);
    expect(await page.evaluate(() => window.__T.cumpleanos_felicitados.length)).toBe(0);
  });

  test("los felicitados se pueden ver y volver a la lista", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await preparar(page);
    await ir(page, "hoy", "cumples");
    const caja = page.locator("#h-cumples");
    await Promise.all([context.waitForEvent("page"), caja.getByRole("button", { name: "Felicitar a Simba por WhatsApp" }).click()]);
    await expect(caja.locator(".cumple-item")).toHaveCount(1);
    await page.check("#h-ver-felicitados");
    await expect(caja).toContainText("Felicitado el");
    await caja.getByRole("button", { name: "Volver a la lista" }).click();
    await expect(caja.locator(".cumple-item")).toHaveCount(2);
  });

  test("al felicitar a todos queda el mensaje de listo", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await preparar(page);
    await ir(page, "hoy", "cumples");
    const caja = page.locator("#h-cumples");
    for (const m of ["Luna", "Simba"]) {
      await Promise.all([context.waitForEvent("page"), caja.getByRole("button", { name: `Felicitar a ${m} por WhatsApp` }).click()]);
      await expect(caja.getByRole("button", { name: `Felicitar a ${m} por WhatsApp` })).toHaveCount(0);
    }
    await expect(caja).toContainText("Ya felicitaste a todos los de esta semana.");
  });

  test("Agendar desde cumpleaños llena la mascota y el teléfono", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "cumples");
    await page.locator("#h-cumples").getByRole("button", { name: "Agendar" }).first().click();
    await expect(page).toHaveURL(/#\/agendar/);
    await expect(page.locator("#a-mascota")).toHaveValue("Luna");
  });

  test("el colaborador también ve y felicita", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await preparar(page);
    await ir(page, "hoy", "cumples&empleado");
    const caja = page.locator("#h-cumples");
    await expect(caja.locator(".cumple-item")).toHaveCount(2);
    await Promise.all([context.waitForEvent("page"), caja.getByRole("button", { name: "Felicitar a Luna por WhatsApp" }).click()]);
    await expect(aviso(page)).toContainText("Felicitaste a Luna");
  });
});

test.describe("A quién buscar: los cumpleaños van primero", () => {
  test("sin cumpleaños, el orden es el de siempre (más atrasado primero)", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy");
    const items = page.locator("#h-pendientes .buscar-item");
    await expect(items.nth(0)).toContainText("Simba");
    await expect(items.nth(1)).toContainText("Luna");
    await expect(page.locator("#h-pendientes .etiqueta-cumple")).toHaveCount(0);
  });

  test("quien cumple años esta semana sube, el más cercano primero, con su pastel", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "cumples");
    const items = page.locator("#h-pendientes .buscar-item");
    await expect(items.nth(0)).toContainText("Luna"); // cumple hoy
    await expect(items.nth(0).locator(".etiqueta-cumple")).toContainText("¡Hoy cumple 3 años!");
    await expect(items.nth(1)).toContainText("Simba"); // cumple en 3 días
    await expect(items.nth(1).locator(".etiqueta-cumple")).toContainText("Cumple 1 año el ");
  });

  test("base sin v25: el orden de siempre", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "cumples&sinv25");
    await expect(page.locator("#h-pendientes .buscar-item").nth(0)).toContainText("Simba");
  });
});

test.describe("Insignia de cumpleaños", () => {
  test("la ficha muestra el pastel a quien cumple esta semana", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "cumples");
    await page.locator("#h-cumples").getByRole("button", { name: "Luna", exact: true }).click();
    await expect(page.locator(".etiqueta-cumple").first()).toContainText("¡Hoy cumple 3 años!");
  });

  test("Agendar muestra cuándo cumple", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar", "cumples");
    await page.locator("#a-mascota").fill("Simba");
    await page.locator("#a-telefono").fill("3001234567");
    await page.locator("#a-telefono").blur();
    await expect(page.locator("#a-ficha .etiqueta-cumple")).toContainText("Cumple 1 año el ");
  });
});

test.describe("Catálogos → Mensajes", () => {
  test("el administrador escribe su mensaje, ve cómo queda y lo usa al felicitar", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await preparar(page);
    await ir(page, "catalogos", "cumples");
    await page.locator('[data-pestana="mensajes"]').click();
    const campo = page.locator("#cat-msg-cumple");
    await expect(campo).toHaveValue(/sabemos que \{mascota\} cumple \{edad\}/);
    await expect(page.locator("#cat-msg-vista")).toContainText("Luna cumple 3 años mañana");
    await campo.fill("Feliz cumple, ");
    await page.locator('[data-campo-msg="mascota"]').click();
    await expect(campo).toHaveValue("Feliz cumple, {mascota}");
    await expect(page.locator("#cat-msg-vista")).toHaveText("Feliz cumple, Luna");
    await page.click("#cat-msg-guardar");
    await expect(aviso(page)).toContainText("se guardó tu mensaje");
    expect(await page.evaluate(() => window.__T.negocios[0].mensaje_cumpleanos)).toBe("Feliz cumple, {mascota}");
    await ir(page, "hoy", "cumples");
    const [chat] = await Promise.all([context.waitForEvent("page"),
      page.locator("#h-cumples").getByRole("button", { name: "Felicitar a Simba por WhatsApp" }).click()]);
    expect(decodeURIComponent(chat.url())).toContain("text=Feliz cumple, Simba");
  });

  test("campo desconocido o mensaje vacío no se guardan; 'Usar el de Vital' lo deja vacío", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos", "cumples");
    await page.locator('[data-pestana="mensajes"]').click();
    await page.fill("#cat-msg-cumple", "Hola {perro}");
    await page.click("#cat-msg-guardar");
    await expect(page.locator("#cat-msg-error")).toContainText("No conozco {perro}");
    await page.fill("#cat-msg-cumple", "   ");
    await page.click("#cat-msg-guardar");
    await expect(page.locator("#cat-msg-error")).toContainText("Escribe el mensaje");
    await page.click("#cat-msg-vital");
    await expect(aviso(page)).toContainText("se usará el mensaje de Vital");
    expect(await page.evaluate(() => window.__T.negocios[0].mensaje_cumpleanos)).toBeNull();
    await expect(page.locator("#cat-msg-cumple")).toHaveValue(/sabemos que/);
  });

  test("el colaborador ve el mensaje pero no lo cambia", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos", "cumples&empleado");
    await page.locator('[data-pestana="mensajes"]').click();
    await expect(page.locator("#cat-msg-cumple")).toHaveAttribute("readonly", "");
    await expect(page.locator("#cat-msg-guardar")).toHaveCount(0);
    await expect(page.locator(".aviso-fijo")).toContainText("Solo el administrador");
  });
});

test("Agendar: la fecha de nacimiento es el último campo antes de Agendar cita", async ({ page }) => {
  await preparar(page);
  await ir(page, "agendar");
  const orden = await page.evaluate(() => [...document.querySelectorAll("#form-agendar input, #form-agendar select")].filter((e) => e.offsetParent).map((e) => e.id).filter(Boolean));
  expect(orden[orden.length - 1]).toBe("a-nacimiento");
  expect(orden.indexOf("a-motivo")).toBe(orden.length - 2);
});
