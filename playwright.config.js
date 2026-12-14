// Pruebas automáticas de la interfaz con Playwright.
// Correr:  npm install   (una sola vez)   y luego   npm test
// No usan tu base de datos real: Supabase se reemplaza por pruebas/supabase-falso.js.
// En GitHub (CI) se corren solas en cada PR: ver .github/workflows/pruebas.yml
const { defineConfig } = require("@playwright/test");
const enGitHub = !!process.env.CI;

module.exports = defineConfig({
  testDir: "./pruebas",
  timeout: 30000,
  // En GitHub se reintenta una vez: si pasa al segundo intento, el reporte la marca como "inestable" (flaky).
  retries: enGitHub ? 1 : 0,
  forbidOnly: enGitHub, // un test.only olvidado no puede dejar pasar el resto sin correr
  reporter: enGitHub
    ? [["github"], ["list"], ["html", { open: "never", outputFolder: "pruebas/reporte" }]]
    : [["list"], ["html", { open: "never", outputFolder: "pruebas/reporte" }]],
  use: { baseURL: "http://localhost:8765", locale: "es-CO", timezoneId: "America/Bogota", trace: "retain-on-failure" },
  projects: [
    { name: "sitio", testIgnore: /accesibilidad\.spec\.js/ },
    { name: "accesibilidad", testMatch: /accesibilidad\.spec\.js/ },
  ],
  webServer: { command: "node pruebas/servidor.js", url: "http://localhost:8765/index.html", reuseExistingServer: !enGitHub },
});
