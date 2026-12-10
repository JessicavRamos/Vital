// Accesibilidad con axe (la herramienta estándar): revisa cada pantalla en modo claro y oscuro.
// Falla si encuentra problemas "graves" o "críticos" (contraste, campos sin nombre, roles mal puestos…).
// Correr:  npm run test:accesibilidad      (necesita  npm install  una vez, para bajar axe)
const { test, expect } = require("@playwright/test");
const { preparar, ir, PANTALLAS_ADMIN } = require("./ayuda");

let AxeBuilder = null;
try { AxeBuilder = require("@axe-core/playwright").default; } catch (e) { /* aún no está instalado */ }

const PANTALLAS = [...PANTALLAS_ADMIN, "negocios"];

for (const tema of ["light", "dark"]) {
  test.describe(`Accesibilidad (axe) · modo ${tema === "light" ? "claro" : "oscuro"}`, () => {
    test.use({ colorScheme: tema });
    test.skip(!AxeBuilder, "Falta instalar axe: corre  npm install");
    for (const pantalla of PANTALLAS) {
      test(pantalla, async ({ page }, info) => {
        await preparar(page);
        await ir(page, pantalla, "dalu");
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        const graves = r.violations.filter((v) => ["serious", "critical"].includes(v.impact));
        const resumen = r.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length}) → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
        // Todo lo encontrado (también lo leve) queda adjunto en el reporte
        await info.attach(`axe-${pantalla}-${tema}.json`, { body: JSON.stringify(r.violations, null, 2), contentType: "application/json" });
        expect(graves.map((v) => v.id), resumen.join("\n")).toEqual([]);
      });
    }
  });
}

// Cumpleaños (v25): Hoy con la lista de cumpleaños y Catálogos → Mensajes
for (const tema of ["light", "dark"]) {
  test.describe(`Accesibilidad (axe) · cumpleaños · ${tema === "light" ? "claro" : "oscuro"}`, () => {
    test.use({ colorScheme: tema });
    test.skip(!AxeBuilder, "Falta instalar axe: corre  npm install");
    for (const [nombre, ruta, pestana] of [["hoy con cumpleaños", "hoy", null], ["catálogos mensajes", "catalogos", "mensajes"]]) {
      test(nombre, async ({ page }) => {
        await preparar(page);
        await ir(page, ruta, "cumples");
        if (pestana) { await page.locator(`[data-pestana="${pestana}"]`).click(); await expect(page.locator("#cat-msg-vista")).not.toBeEmpty(); }
        else await expect(page.locator(".cumple-item").first()).toBeVisible();
        const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        const graves = r.violations.filter((v) => ["serious", "critical"].includes(v.impact));
        expect(graves.map((v) => `${v.id} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      });
    }
  });
}
