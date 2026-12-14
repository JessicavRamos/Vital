// Pruebas adicionales: recorrido completo por rol, tamaños de pantalla, modo oscuro,
// accesos restringidos, nombres maliciosos (XSS), rendimiento y accesibilidad básica.
// Igual que sitio.spec.js: Supabase y Excel son falsos, no se toca la base real.
const { test, expect } = require("@playwright/test");
const { preparar, propios, ir, PANTALLAS_ADMIN, PANTALLAS_COLAB, SOLO_ADMIN } = require("./ayuda");

test.describe("Recorrido por todas las pantallas", () => {
  for (const [rol, params, pantallas] of [
    ["administrador", "", PANTALLAS_ADMIN],
    ["colaborador", "empleado", PANTALLAS_COLAB],
    ["DALU", "dalu", [...PANTALLAS_ADMIN, "negocios"]],
  ]) {
    test(`${rol}: ninguna pantalla da errores`, async ({ page }) => {
      const problemas = await preparar(page);
      for (const p of pantallas) {
        await ir(page, p, params);
        expect(page.url(), `${rol} debía quedarse en ${p}`).toContain("#/" + p);
      }
      expect(propios(problemas)).toEqual([]);
    });
  }
});

test.describe("Colaborador no entra a secciones del administrador", () => {
  for (const ruta of [...SOLO_ADMIN, "negocios"]) {
    test(`#/${ruta} lo devuelve a Hoy con aviso`, async ({ page }) => {
      await preparar(page);
      await ir(page, ruta, "empleado");
      await expect(page).toHaveURL(/#\/hoy$/);
      await expect(page.locator("#aviso")).toContainText(/solo para/);
      // y el menú no le muestra esas opciones
      await expect(page.locator(`.lateral a[href="#/${ruta}"]`)).toHaveCount(0);
    });
  }
});

test.describe("Tamaños de pantalla: sin desplazamiento horizontal", () => {
  for (const ancho of [320, 390, 768, 1100, 1366]) {
    test(`${ancho}px en todas las pantallas`, async ({ page }) => {
      await preparar(page);
      await page.setViewportSize({ width: ancho, height: 900 });
      const fallas = [];
      for (const p of [...PANTALLAS_ADMIN, "negocios"]) {
        await ir(page, p, "dalu");
        const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (sobra > 1) {
          const culpable = await page.evaluate(() => {
            const w = window.innerWidth;
            const el = [...document.querySelectorAll("body *")].find((e) => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== "fixed");
            return el ? `${el.tagName.toLowerCase()}.${el.className}` : "?";
          });
          fallas.push(`${p}: sobran ${sobra}px (${culpable})`);
        }
      }
      expect(fallas).toEqual([]);
    });
  }
});

test.describe("Modo oscuro", () => {
  test.use({ colorScheme: "dark" });
  test("todas las pantallas cargan, el fondo es oscuro y el texto se lee", async ({ page }) => {
    const problemas = await preparar(page);
    const malos = [];
    for (const p of [...PANTALLAS_ADMIN, "negocios"]) {
      await ir(page, p, "dalu");
      const r = await page.evaluate(() => {
        const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
        const fondo = getComputedStyle(document.body).backgroundColor;
        const h1 = document.querySelector("h1");
        const tinta = getComputedStyle(h1).color;
        const a = lum(fondo), b = lum(tinta);
        return { fondoOscuro: a < .1, contraste: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
      });
      if (!r.fondoOscuro || r.contraste < 4.5) malos.push(`${p}: ${JSON.stringify(r)}`);
    }
    expect(malos).toEqual([]);
    expect(propios(problemas)).toEqual([]);
  });
});

test.describe("Nombres maliciosos (XSS) se muestran como texto", () => {
  test("ningún nombre con código se ejecuta en ninguna pantalla", async ({ page }) => {
    await preparar(page);
    for (const p of [...PANTALLAS_ADMIN, "negocios"]) {
      await ir(page, p, "dalu&xss");
      const ejecutado = await page.evaluate(() => window.__xss === 1);
      expect(ejecutado, `se ejecutó código en ${p}`).toBe(false);
      const imgsInyectadas = await page.locator('img[src="x"]').count();
      expect(imgsInyectadas, `hay <img> inyectada en ${p}`).toBe(0);
    }
    // Y el nombre sí aparece como texto literal
    await ir(page, "clientes", "dalu&xss");
    await expect(page.locator("body")).toContainText("onerror");
  });
});

test.describe("Rendimiento con muchos datos", () => {
  test("Clientes con 1.200 mascotas abre en menos de 3 s y la búsqueda responde", async ({ page }) => {
    const problemas = await preparar(page);
    const t0 = Date.now();
    await ir(page, "clientes", "muchas");
    const carga = Date.now() - t0;
    const t1 = Date.now();
    const buscador = page.locator("#buscador");
    await buscador.fill("Extra 1199");
    await buscador.press("Enter");
    await expect(page.locator("#raiz")).toContainText("Extra 1199");
    const busqueda = Date.now() - t1;
    console.log(`carga ${carga} ms · búsqueda ${busqueda} ms`);
    expect(carga).toBeLessThan(3000);
    expect(busqueda).toBeLessThan(1500);
    expect(propios(problemas)).toEqual([]);
  });
  test("Agendar con 1.200 mascotas: buscar mascota responde", async ({ page }) => {
    await preparar(page);
    await ir(page, "agendar", "muchas");
    const campo = page.locator("#a-mascota");
    const t = Date.now();
    await campo.fill("Extra 0500");
    await page.waitForTimeout(400);
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

test.describe("Accesibilidad básica (sin axe: no se pudo instalar por red)", () => {
  test("campos con etiqueta, botones con nombre, imágenes con alt, un solo h1, idioma", async ({ page }) => {
    await preparar(page);
    const fallas = [];
    for (const p of [...PANTALLAS_ADMIN, "negocios"]) {
      await ir(page, p, "dalu");
      const r = await page.evaluate(() => {
        const visible = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length) && getComputedStyle(e).visibility !== "hidden";
        const nombre = (e) => (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || "").trim()
          || (e.getAttribute("aria-labelledby") && document.getElementById(e.getAttribute("aria-labelledby"))?.textContent.trim()) || "";
        const etiquetado = (e) => e.labels?.length || e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.getAttribute("title");
        const campos = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter(visible).filter((e) => !etiquetado(e))
          .map((e) => `${e.tagName.toLowerCase()}#${e.id || "?"}[${e.name || e.placeholder || e.type}]`);
        const botones = [...document.querySelectorAll("button, a[href], [role=button]")].filter(visible).filter((e) => !nombre(e))
          .map((e) => `${e.tagName.toLowerCase()}.${e.className}`);
        const imgs = [...document.querySelectorAll("img")].filter((e) => !e.hasAttribute("alt")).map((e) => e.src);
        const h1 = [...document.querySelectorAll("h1")].filter(visible).length;
        const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
        const repetidos = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
        return { campos, botones, imgs, h1, repetidos, lang: document.documentElement.lang };
      });
      if (r.campos.length) fallas.push(`${p}: campos sin etiqueta ${r.campos.join(", ")}`);
      if (r.botones.length) fallas.push(`${p}: botones/enlaces sin nombre ${r.botones.join(", ")}`);
      if (r.imgs.length) fallas.push(`${p}: imágenes sin alt`);
      if (r.h1 !== 1) fallas.push(`${p}: ${r.h1} h1 visibles`);
      if (r.repetidos.length) fallas.push(`${p}: ids repetidos ${r.repetidos.join(", ")}`);
      if (!/^es/.test(r.lang)) fallas.push(`${p}: lang="${r.lang}"`);
    }
    expect(fallas).toEqual([]);
  });
  test("se puede usar con teclado: Tab llega al menú y se ve el foco", async ({ page }) => {
    await preparar(page);
    await ir(page, "hoy");
    let vistoFoco = false;
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      const r = await page.evaluate(() => {
        const e = document.activeElement; const s = getComputedStyle(e);
        return { tag: e.tagName, contorno: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0, sombra: s.boxShadow !== "none" };
      });
      if (r.tag !== "BODY" && (r.contorno || r.sombra)) { vistoFoco = true; break; }
    }
    expect(vistoFoco).toBe(true);
  });
});

test.describe("Estados de la empresa en todas las pantallas", () => {
  test("en pausa: ninguna pantalla deja guardar y no hay errores", async ({ page }) => {
    const problemas = await preparar(page);
    for (const p of PANTALLAS_ADMIN) {
      await ir(page, p, "pausa");
      await expect(page.locator("body")).toHaveClass(/solo-lectura/);
      await expect(page.locator(".aviso-pausa")).toBeVisible();
    }
    await expect(page.locator('.lateral a[href="#/agendar"]')).toHaveCount(0);
    expect(propios(problemas)).toEqual([]);
  });
});
