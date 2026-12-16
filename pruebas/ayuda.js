// Utilidades compartidas por adicionales.spec.js y accesibilidad.spec.js.
const { expect } = require("@playwright/test");
const path = require("path");
const fs = require("fs");

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
const EXCEL_CDN = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
const CONFIG_PRUEBAS = fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8")
  .replace("PEGA_AQUI_LA_URL_DE_PRUEBAS", "https://pruebas-automaticas.supabase.co")
  .replace("PEGA_AQUI_LA_CLAVE_DE_PRUEBAS", "clave-de-mentira");

const PANTALLAS_ADMIN = ["hoy", "agendar", "agenda", "clientes", "reportes", "catalogos", "sedes", "usuarios", "nomina", "suscripcion"];
const PANTALLAS_COLAB = ["hoy", "agendar", "agenda", "clientes", "catalogos"];
const SOLO_ADMIN = ["reportes", "sedes", "usuarios", "nomina", "suscripcion"];

// Prepara la página: Supabase y Excel falsos, sin internet, y junta los errores que aparezcan.
async function preparar(page, opciones = {}) {
  const problemas = [];
  // Fecha fija (a mitad de quincena) para que las pruebas no dependan del día en que se corren.
  // Una prueba puede pedir otra con { fecha: "..." } o la real con { fecha: null }.
  const fecha = opciones.fecha === undefined ? "2026-12-09T10:00:00-05:00" : opciones.fecha;
  if (fecha) await page.clock.install({ time: new Date(fecha) });
  page.on("pageerror", (e) => problemas.push("pageerror: " + e));
  page.on("console", (m) => { if (m.type() === "error") problemas.push("console: " + m.text()); });
  // Cualquier otra petición externa (fuentes, CDN) se corta para que la prueba no dependa de internet
  // (va primero: en Playwright la última regla registrada gana)
  await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await page.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ body: CONFIG_PRUEBAS, contentType: "text/javascript" }));
  await page.route(SUPABASE_CDN, (r) => r.fulfill({ path: path.join(__dirname, "supabase-falso.js"), contentType: "text/javascript" }));
  await page.route(EXCEL_CDN, (r) => r.fulfill({ body: "window.XLSX={utils:{}}", contentType: "text/javascript" }));
  // En Hoy, A quién buscar y Nómina empiezan cerradas; para las pruebas de su contenido se dejan abiertas.
  // (menu.spec / hoy.spec prueban cómo empiezan de verdad)
  if (!opciones.plegablesDeVerdad) await page.addInitScript(() => {
    try { if (!localStorage.getItem("vital.plegables")) localStorage.setItem("vital.plegables", JSON.stringify({ "h-buscar": true, "h-nomina-caja": true })); } catch (e) { /* nada */ }
  });
  return problemas;
}
// Solo cuentan errores propios: los de recursos externos cortados a propósito no.
const propios = (lista) => lista.filter((p) => !/ERR_FAILED|ERR_INTERNET|net::|Failed to load resource/.test(p));

async function ir(page, ruta, params = "") {
  await page.goto(`/index.html${params ? "?" + params : ""}#/${ruta}`);
  await expect(page.locator("h1").first()).toBeVisible();
  // Asegura que es el panel de verdad y no la pantalla de configuración o de error
  await expect(page.locator(".lateral"), "no cargó el panel").toHaveCount(1);
  await page.waitForTimeout(250);
}

module.exports = { preparar, propios, ir, PANTALLAS_ADMIN, PANTALLAS_COLAB, SOLO_ADMIN };
