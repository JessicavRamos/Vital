// Precio bebé (v22): columna Bebé en Catálogos, fecha de nacimiento en la ficha y precio sugerido al agendar.
const { test, expect } = require("@playwright/test");
const { preparar, ir } = require("./ayuda");
const aviso = (page) => page.locator("#aviso");
const elegirLuna = async (page) => {
  await page.locator("#a-mascota").fill("Luna");
  await page.locator("#a-telefono").fill("3001234567");
  await page.locator("#a-telefono").blur();
  await expect(page.locator("#a-ficha")).toContainText("Ya vino antes");
};

test.describe("Catálogos: columna Bebé", () => {
  test("el administrador ve y cambia el precio Bebé de cada raza", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos");
    await expect(page.locator(".tabla-razas thead")).toContainText("Bebé");
    const criollo = page.locator('#tabla-razas tr[data-id="1"] input[data-campo="precio_bano_bebe"]');
    await expect(criollo).toHaveValue("22000");
    const persa = page.locator('#tabla-razas tr[data-id="2"] input[data-campo="precio_bano_bebe"]');
    await expect(persa).toHaveValue("");
    await persa.fill("30000");
    await persa.dispatchEvent("change");
    await expect(aviso(page)).toContainText("Guardado.");
    expect(await page.evaluate(() => window.__T.precios_sede.find((p) => p.sede_id === 1 && p.raza_id === 2).precio_bano_bebe)).toBe(30000);
  });

  test("hasta qué edad es bebé se cambia en Catálogos", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos");
    await page.fill("#cat-meses-bebe", "4");
    await page.locator("#cat-meses-bebe").dispatchEvent("change");
    await expect(aviso(page)).toContainText("bebé hasta los 4 meses");
    expect(await page.evaluate(() => window.__T.negocios[0].meses_bebe)).toBe(4);
    await page.fill("#cat-meses-bebe", "40");
    await page.locator("#cat-meses-bebe").dispatchEvent("change");
    await expect(aviso(page)).toContainText("entre 1 y 24");
  });

  test("agregar raza con precio Bebé", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos");
    await page.getByRole("button", { name: "Agregar raza" }).click();
    await page.fill("#r-nombre", "Beagle");
    await page.fill("#r-bano", "40000");
    await page.fill("#r-bebe", "25000");
    await page.getByRole("button", { name: "Agregar raza", exact: true }).last().click();
    await expect(aviso(page)).toContainText("Beagle quedó agregada.");
    const precio = await page.evaluate(() => { const r = window.__T.razas.find((x) => x.nombre === "Beagle"); const ps = window.__T.precios_sede.find((p) => p.raza_id === r.id); return ps ? ps.precio_bano_bebe : r.precio_bano_bebe; });
    expect(precio).toBe(25000);
  });

  test("el colaborador ve la columna Bebé sin poder cambiarla", async ({ page }) => {
    await preparar(page);
    await ir(page, "catalogos", "empleado");
    await expect(page.locator("#pantalla table")).toContainText("Bebé");
    await expect(page.locator("#pantalla table")).toContainText("$22.000");
    await expect(page.locator('input[data-campo="precio_bano_bebe"]')).toHaveCount(0);
  });
});

test.describe("Agendar: precio de baño bebé", () => {
  test("Luna de 3 meses: Baño sugiere el precio bebé de su raza", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar", "lunabebe");
    await elegirLuna(page);
    await expect(page.locator("#a-ficha")).toContainText("3 meses");
    await expect(page.locator("#a-ficha .etiqueta-bebe")).toHaveText("Bebé");
    await expect(page.locator("#a-precio")).toHaveValue("22000");
    await expect(page.locator("#a-ficha")).toContainText("Precio de baño bebé (tiene 3 meses)");
    // Otro servicio: precio normal
    await page.selectOption("#a-servicio", { label: "Corte" });
    await expect(page.locator("#a-precio")).toHaveValue("35000");
  });

  test("si la cita es cuando ya cumplió los 6 meses, se sugiere el precio normal", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar", "lunabebe");
    await elegirLuna(page);
    await expect(page.locator("#a-precio")).toHaveValue("22000");
    await page.evaluate(() => elegirFecha(document.querySelector("#a-dia"), sumarDias(hoyISO(), 100)));
    await expect(page.locator("#a-precio")).toHaveValue("30000"); // normal (Criollo)
  });

  test("escribir la fecha de nacimiento al agendar la cambia a precio bebé y se guarda en la mascota", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar");
    await elegirLuna(page);
    await expect(page.locator("#a-precio")).toHaveValue("30000"); // normal (Criollo)
    await page.evaluate(() => elegirFecha(document.querySelector("#a-nacimiento"), sumarDias(hoyISO(), -60)));
    await expect(page.locator("#a-precio")).toHaveValue("22000");
    await page.getByRole("button", { name: "Agendar cita" }).click();
    await expect(aviso(page)).toContainText("Cita agendada");
    const nac = await page.evaluate(() => window.__T.mascotas.find((m) => m.id === 1).fecha_nacimiento);
    expect(nac).toBe(await page.evaluate(() => sumarDias(hoyISO(), -60)));
  });

  test("raza sin precio Bebé: se sugiere el normal y se explica", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar");
    await page.fill("#a-mascota", "Nieve");
    await page.fill("#a-telefono", "3209990000");
    await page.fill("#a-dueno", "Marta");
    await page.selectOption("#a-especie", "gato");
    await page.selectOption("#a-raza", { label: "Persa" });
    await page.evaluate(() => elegirFecha(document.querySelector("#a-nacimiento"), sumarDias(hoyISO(), -45)));
    await expect(page.locator("#a-precio")).toHaveValue("40000"); // normal (Persa)
    await expect(page.locator("#a-ficha")).toContainText("su raza no tiene precio Bebé");
    await page.getByRole("button", { name: "Agendar cita" }).click();
    await expect(aviso(page)).toContainText("Cita agendada");
    const nueva = await page.evaluate(() => window.__T.mascotas.find((m) => m.nombre === "Nieve"));
    expect(nueva.fecha_nacimiento).toBeTruthy();
  });

  test("fecha de nacimiento futura: no deja agendar", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar");
    await page.fill("#a-mascota", "Futuro");
    await page.fill("#a-telefono", "3209990001");
    await page.fill("#a-dueno", "Marta");
    await page.evaluate(() => { const i = document.querySelector("#a-nacimiento"); i.removeAttribute("max"); elegirFecha(i, sumarDias(hoyISO(), 3)); });
    await page.getByRole("button", { name: "Agendar cita" }).click();
    await expect(page.locator("#a-error")).toContainText("no puede ser futura");
  });
});

test.describe("Ficha de la mascota: fecha de nacimiento y edad", () => {
  test("se guarda en la ficha y muestra la edad con la marca Bebé", async ({ page }) => {
    await preparar(page);
    await ir(page, "clientes");
    await page.locator("#c-lista button.enlace", { hasText: "Luna" }).click();
    await page.evaluate(() => elegirFecha(document.querySelector("#f-nacimiento"), sumarDias(hoyISO(), -70)));
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(aviso(page)).toContainText("Cambios guardados.");
    await expect(page.locator(".ficha-sub")).toContainText("2 meses");
    await expect(page.locator(".ficha-sub .etiqueta-bebe")).toHaveText("Bebé");
  });
});

test.describe("Sin el SQL v22 en la base", () => {
  test("no aparece nada de bebé y todo sigue funcionando", async ({ page }) => {
    const errores = await preparar(page);
    await ir(page, "catalogos", "sinv22");
    await expect(page.locator(".tabla-razas thead")).not.toContainText("Bebé");
    await expect(page.locator("#cat-meses-bebe")).toHaveCount(0);
    await ir(page, "agendar", "sinv22");
    await expect(page.locator("#a-nacimiento")).toHaveCount(0);
    await ir(page, "clientes", "sinv22");
    await page.locator("#c-lista button.enlace", { hasText: "Luna" }).click();
    await expect(page.locator("#f-nacimiento")).toHaveCount(0);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(aviso(page)).toContainText("Cambios guardados.");
    expect(errores.filter((e) => !/net::|Failed to load/.test(e))).toEqual([]);
  });
});
