// Menú agrupado (5 grupos, se abren de a uno) y barra de abajo en el celular.
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir } = require("./ayuda");

test.describe("Menú agrupado", () => {
  test("administrador: Hoy y Clientes sueltos; Citas, Equipo y Mi negocio como grupos", async ({ page }) => {
    const problemas = await preparar(page);
    await ir(page, "hoy");
    const menu = page.locator("#menu-secciones");
    await expect(menu.locator(":scope > a")).toHaveText(["Hoy", "Clientes y mascotas"]);
    await expect(menu.locator(".grupo-boton")).toHaveText(["Citas", "Equipo", "Mi negocio"]);
    await expect(menu.locator(".grupo-boton[aria-expanded='true']")).toHaveCount(0);
    await expect(menu.getByRole("link", { name: "Agendar" })).toBeHidden();
    // La flecha de cada grupo es pequeña y va dentro de su botón (no choca con otros estilos)
    const flechas = await page.evaluate(() => [...document.querySelectorAll(".grupo-boton svg:last-child")].map((s) => {
      const b = s.getBoundingClientRect(), p = s.parentElement.getBoundingClientRect();
      return b.width <= 20 && b.top >= p.top && b.bottom <= p.bottom; }));
    expect(flechas).toEqual([true, true, true]);
    expect(propios(problemas)).toEqual([]);
  });

  test("el grupo de la pantalla actual está abierto", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos");
    const negocio = page.locator('.grupo-boton[data-grupo="negocio"]');
    await expect(negocio).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator('#grupo-negocio a[aria-current="page"]')).toHaveText("Catálogos");
    await expect(page.locator("#grupo-negocio a")).toHaveText(["Reportes", "Catálogos", "Sedes", "Suscripción"]);
  });

  test("se abre un grupo a la vez", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy");
    await page.locator('.grupo-boton[data-grupo="citas"]').click();
    await expect(page.locator("#grupo-citas")).toBeVisible();
    await page.locator('.grupo-boton[data-grupo="equipo"]').click();
    await expect(page.locator("#grupo-equipo")).toBeVisible();
    await expect(page.locator("#grupo-citas")).toBeHidden();
    await page.locator('.grupo-boton[data-grupo="equipo"]').click();
    await expect(page.locator("#grupo-equipo")).toBeHidden();
    await page.locator('.grupo-boton[data-grupo="citas"]').click();
    await page.locator("#grupo-citas").getByRole("link", { name: "Agenda", exact: true }).click();
    await expect(page).toHaveURL(/#\/agenda$/);
  });

  test("colaborador: los grupos con una sola opción se muestran sueltos", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy", "empleado");
    const menu = page.locator("#menu-secciones");
    await expect(menu.locator(".grupo-boton")).toHaveText(["Citas"]);
    await expect(menu.locator(":scope > a")).toHaveText(["Hoy", "Clientes y mascotas", "Catálogos"]);
    await expect(menu).not.toContainText("Equipo");
  });
});

test.describe("Celular: barra de abajo", () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test("muestra Hoy, Agendar, Agenda, Clientes y Más; Más abre el menú", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy");
    const barra = page.locator(".barra-inferior");
    await expect(barra).toBeVisible();
    await expect(barra.locator("a, button")).toHaveText(["Hoy", "Agendar", "Agenda", "Clientes", "Más"]);
    await expect(barra.locator('a[aria-current="page"]')).toHaveText("Hoy");
    await expect(page.locator("#menu-secciones")).toBeHidden();
    await barra.getByRole("button", { name: "Más" }).click();
    await expect(page.locator("#menu-secciones")).toBeVisible();
    await page.locator('.grupo-boton[data-grupo="negocio"]').click();
    await page.getByRole("link", { name: "Reportes" }).click();
    await expect(page).toHaveURL(/#\/reportes/);
    await expect(page.locator("#menu-secciones")).toBeHidden();
  });

  test("la barra no tapa el contenido ni hace scroll de lado", async ({ page }) => {
    await preparar(page);
    await ir(page, "clientes");
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(1);
    const pad = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".principal")).paddingBottom));
    expect(pad).toBeGreaterThanOrEqual(80);
  });

  test("en computador no hay barra de abajo", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await preparar(page);
    await ir(page, "hoy");
    await expect(page.locator(".barra-inferior")).toBeHidden();
  });
});
