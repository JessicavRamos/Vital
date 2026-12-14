// Agenda: filtro Día / Semana y "Buscar citas" aparte.
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir } = require("./ayuda");

test("Agenda: el filtro es Día / Semana; Buscar citas es un botón aparte que se cierra", async ({ page }) => {
  const problemas = await preparar(page);
  await ir(page, "agenda");
  await expect(page.getByRole("tab")).toHaveText(["Día", "Semana"]);
  await expect(page.getByRole("tab", { name: "Día" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Semana" }).click();
  await expect(page.getByRole("tab", { name: "Semana" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "7 días después" })).toBeVisible();
  await page.getByRole("button", { name: "Buscar citas" }).click();
  await expect(page.locator(".hoja-vital")).toContainText("Todas las citas");
  await expect(page.getByRole("button", { name: "Cerrar búsqueda" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Cerrar búsqueda" }).click();
  await expect(page.getByRole("tab", { name: "Día" })).toHaveAttribute("aria-selected", "true");
  expect(propios(problemas)).toEqual([]);
});
