// Sedes en tarjetas: sin perder funciones (renombrar, pausar/activar, agregar, límite del plan).
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir } = require("./ayuda");

test.describe("Sedes en tarjetas", () => {
  test("cada sede es una tarjeta con estado, personas y citas del mes; el plan como barra", async ({ page }) => {
    const problemas = await preparar(page);
    await ir(page, "sedes");
    const t = page.locator(".sede-tarjeta").first();
    await expect(t.locator("input")).toHaveValue("Sede principal");
    await expect(t).toContainText("Activa");
    await expect(t.locator(".sede-datos")).toContainText("2 personas");
    await expect(t.locator(".sede-datos")).toContainText("este mes");
    await expect(page.locator("#sd-plan .uso-barra")).toHaveAttribute("aria-label", /1 de \d+ sedes/);
    await expect(page.locator("#sd-quedan")).toContainText("en tu plan");
    expect(propios(problemas)).toEqual([]);
  });

  test("Nueva sede lleva al campo; se agrega y aparece como tarjeta", async ({ page }) => {
    await preparar(page);
    await ir(page, "sedes");
    await page.getByRole("button", { name: "Nueva sede" }).click();
    await expect(page.locator("#sd-nombre")).toBeFocused();
    await page.keyboard.type("Sede Sur");
    await page.getByRole("button", { name: "Agregar sede" }).click();
    await expect(page.locator(".sede-tarjeta")).toHaveCount(2);
  });

  test("pausar y activar desde ⋯, con confirmación", async ({ page }) => {
    await preparar(page);
    await ir(page, "sedes", "dossedes");
    const norte = page.locator('.sede-tarjeta:has(input[value="Sede Norte"])');
    await norte.getByRole("button", { name: /Más acciones/ }).click();
    await page.getByRole("menuitem", { name: "Pausar sede" }).click();
    await page.getByRole("button", { name: "Sí, pausar" }).click();
    await expect(page.locator('.sede-tarjeta:has(input[value="Sede Norte"])')).toContainText("Pausada");
    await page.locator('.sede-tarjeta:has(input[value="Sede Norte"])').getByRole("button", { name: /Más acciones/ }).click();
    await page.getByRole("menuitem", { name: "Activar sede" }).click();
    await page.getByRole("button", { name: "Sí, activar" }).click();
    await expect(page.locator('.sede-tarjeta:has(input[value="Sede Norte"])')).toContainText("Activa");
  });

  test("con una sola sede activa no deja pausarla", async ({ page }) => {
    await preparar(page);
    await ir(page, "sedes");
    await page.locator(".sede-tarjeta").first().getByRole("button", { name: /Más acciones/ }).click();
    await page.getByRole("menuitem", { name: /debe quedar al menos una/ }).click();
    await expect(page.locator("#aviso")).toContainText("Debe quedar al menos una sede activa");
    await expect(page.locator(".sede-tarjeta").first()).toContainText("Activa");
  });

  test("Cambiar nombre desde ⋯ pone el cursor en el nombre", async ({ page }) => {
    await preparar(page);
    await ir(page, "sedes");
    await page.locator(".sede-tarjeta").first().getByRole("button", { name: /Más acciones/ }).click();
    await page.getByRole("menuitem", { name: "Cambiar nombre" }).click();
    await expect(page.locator(".sede-tarjeta input").first()).toBeFocused();
  });
});
