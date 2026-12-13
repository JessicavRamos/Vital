// Hoy simplificado: un botón principal, 4 cifras, una acción por cita y tarjetas que se abren y se cierran.
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir } = require("./ayuda");

test.describe("Hoy simplificado", () => {
  test("cabeza con saludo, fecha y el botón Agendar cita", async ({ page }) => {
    const problemas = await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy");
    await expect(page.locator(".hoy-cabeza .hoy-fecha")).toContainText(/^[A-ZÁÉÍÓÚ]/);
    await page.locator(".hoy-cabeza").getByRole("link", { name: "Agendar cita" }).click();
    await expect(page).toHaveURL(/#\/agendar/);
    expect(propios(problemas)).toEqual([]);
  });

  test("4 cifras en tarjetas", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy");
    await expect(page.locator("#h-cifras .cifra")).toHaveText(["Citas de hoy2", "Por atender1", "Cobrado$35.000", "Por cobrar$40.000"]);
  });

  test("cada cita tiene una sola acción visible; el recordatorio por WhatsApp está en ⋯", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy");
    const pendiente = page.locator("#h-citas .jornada-cita:not(.hecha)").first();
    await expect(pendiente.getByRole("button", { name: "Terminar" })).toBeVisible();
    await expect(pendiente.locator("[data-recordar]")).toHaveCount(0);
    await pendiente.getByRole("button", { name: "Más acciones" }).click();
    await expect(page.getByRole("menuitem", { name: "Enviar recordatorio por WhatsApp" })).toBeVisible();
  });

  test("por defecto: Cumpleaños abierta; A quién buscar cerrada con resumen", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy", "cumples");
    await expect(page.locator("#h-cumples")).toHaveAttribute("open", "");
    await expect(page.locator("#h-cumples .buscar-item").first()).toBeVisible();
    const buscar = page.locator("#h-buscar");
    await expect(buscar).not.toHaveAttribute("open", "");
    await expect(page.locator("#h-resumen-buscar")).toBeVisible();
    await expect(page.locator("#h-resumen-buscar")).toContainText("tarde");
    await expect(page.locator("#h-pendientes")).toBeHidden();
    await page.locator("#h-buscar > summary").click();
    await expect(page.locator("#h-pendientes .buscar-item").first()).toBeVisible();
    await expect(page.locator("#h-resumen-buscar")).toBeHidden();
  });

  test("recuerda cómo dejaste cada tarjeta", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy", "cumples");
    await page.locator("#h-buscar > summary").click();
    await page.locator("#h-cumples > summary").click();
    await page.reload();
    await expect(page.locator("#h-buscar")).toHaveAttribute("open", "");
    await expect(page.locator("#h-cumples")).not.toHaveAttribute("open", "");
    await expect(page.locator("#h-cumples .plegable-resumen")).toContainText("Luna");
  });

  test("Nómina: tarjeta cerrada que dice de qué se trata; se abre y lleva a la liquidación", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy", "diadepago");
    const caja = page.locator("#h-nomina-caja");
    await expect(caja).toBeVisible();
    await expect(caja).not.toHaveAttribute("open", "");
    await expect(page.locator("#h-resumen-nomina")).toContainText(/día de pago|pendiente el pago/);
    await caja.locator("summary").click();
    await expect(caja.getByRole("link", { name: "Ver liquidación" })).toBeVisible();
  });

  test("sin avisos de nómina, la tarjeta no aparece; el colaborador no la tiene", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy", "empleado");
    await expect(page.locator("#h-nomina-caja")).toHaveCount(0);
    await expect(page.locator(".hoy-cabeza").getByRole("link", { name: "Agendar cita" })).toBeVisible();
  });
});

test.describe("Hoy en el celular", () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test("cifras en 2 columnas y sin scroll de lado", async ({ page }) => {
    await preparar(page, { plegablesDeVerdad: true });
    await ir(page, "hoy", "cumples");
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(1);
    const cols = await page.evaluate(() => getComputedStyle(document.querySelector(".cifras-hoy")).gridTemplateColumns.split(" ").length);
    expect(cols).toBe(2);
  });
});
