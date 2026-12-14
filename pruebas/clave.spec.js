// Mi perfil → Cambiar mi contraseña (sin depender del correo) y mensaje claro si el correo de recuperación falla.
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir } = require("./ayuda");

async function abrirClave(page, extra = "") {
  await ir(page, "hoy", extra);
  await page.locator("#perfil").click();
  await page.getByRole("button", { name: "Cambiar mi contraseña" }).click();
  await expect(page.locator("#c-nueva")).toBeFocused();
}

test.describe("Cambiar mi contraseña", () => {
  test("se cambia desde Mi perfil y avisa", async ({ page }) => {
    const problemas = await preparar(page);
    await abrirClave(page);
    await page.fill("#c-nueva", "nueva123");
    await page.fill("#c-repetir", "nueva123");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.locator("#aviso")).toContainText("tu contraseña cambió");
    const log = await page.evaluate(() => window.__log.filter((x) => x[0] === "updateUser" && x[1].password));
    expect(log).toHaveLength(1);
    expect(propios(problemas)).toEqual([]);
  });

  test("valida largo e igualdad antes de enviar", async ({ page }) => {
    await preparar(page);
    await abrirClave(page);
    await page.fill("#c-nueva", "abc");
    await page.fill("#c-repetir", "abc");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.locator("#c-error")).toContainText("al menos 6");
    await page.fill("#c-nueva", "nueva123");
    await page.fill("#c-repetir", "nueva124");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.locator("#c-error")).toContainText("no son iguales");
    expect(await page.evaluate(() => window.__log.filter((x) => x[0] === "updateUser").length)).toBe(0);
  });

  test("mostrar contraseñas y cancelar", async ({ page }) => {
    await preparar(page);
    await abrirClave(page);
    await page.check("#c-ver");
    await expect(page.locator("#c-nueva")).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.locator("#form-mi-clave")).toBeHidden();
    await expect(page.getByRole("button", { name: "Cambiar mi contraseña" })).toBeVisible();
  });

  test("si Supabase pide volver a entrar, lo explica", async ({ page }) => {
    await preparar(page);
    await abrirClave(page, "clavereauth");
    await page.fill("#c-nueva", "nueva123");
    await page.fill("#c-repetir", "nueva123");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.locator("#c-error")).toContainText("cierra sesión, vuelve a entrar");
  });

  test("si es la misma contraseña, lo dice", async ({ page }) => {
    await preparar(page);
    await abrirClave(page, "claveigual");
    await page.fill("#c-nueva", "nueva123");
    await page.fill("#c-repetir", "nueva123");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.locator("#c-error")).toContainText("distinta a la que tienes");
  });

  test("el colaborador también puede cambiarla", async ({ page }) => {
    await preparar(page);
    await abrirClave(page, "empleado");
    await page.fill("#c-nueva", "nueva123");
    await page.fill("#c-repetir", "nueva123");
    await page.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(page.locator("#aviso")).toContainText("tu contraseña cambió");
  });
});

test("Olvidé mi contraseña: si el correo no se puede enviar, el mensaje es claro", async ({ page }) => {
  await preparar(page);
  await page.goto("/index.html?sinsesion&correofalla");
  await page.getByRole("button", { name: /Olvidaste/ }).click();
  await page.fill("#o-correo", "colaboradora@ejemplo.co");
  await page.locator("#form-olvide button[type=submit]").click();
  await expect(page.locator("#form-olvide [role=alert], #form-olvide .error, #form-olvide p").filter({ hasText: "No pudimos enviarte el correo" })).toBeVisible();
});
