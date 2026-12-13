// Pruebas automáticas de DALU Vital (Playwright).
// Supabase y la librería de Excel se reemplazan por versiones falsas: NO se toca tu base real.
const { test, expect } = require("@playwright/test");
const path = require("path");

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
const EXCEL_CDN = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
// Excel falso: guarda en window.__excel las hojas que se iban a descargar.
const EXCEL_FALSO = `window.XLSX = { utils: {
  book_new: () => ({ SheetNames: [], Sheets: {} }),
  aoa_to_sheet: (filas) => ({ filas }), json_to_sheet: (filas) => ({ filas }),
  book_append_sheet: (libro, hoja, nombre) => { libro.SheetNames.push(nombre); libro.Sheets[nombre] = hoja; },
  sheet_add_aoa: () => {}, encode_cell: () => "A1", decode_range: () => ({ s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }), encode_range: () => "A1:A1",
}, writeFile: (libro, nombre) => { window.__excel = { nombre, hojas: libro.SheetNames }; } };`;

// config.js usa la base de pruebas fuera de vital.dalu.pro. Aquí se le ponen datos de mentira
// (Supabase es falso en estas pruebas), así funcionan aunque aún no hayas pegado la base de pruebas.
const fs = require("fs");
const CONFIG_PRUEBAS = fs.readFileSync(path.join(__dirname, "..", "config.js"), "utf8")
  .replace("PEGA_AQUI_LA_URL_DE_PRUEBAS", "https://pruebas-automaticas.supabase.co")
  .replace("PEGA_AQUI_LA_CLAVE_DE_PRUEBAS", "clave-de-mentira");
test.beforeEach(async ({ page }) => {
  await page.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ body: CONFIG_PRUEBAS, contentType: "text/javascript" }));
});

// Abre el sitio como administrador (por defecto) o como colaborador.
async function abrir(page, ruta, { colaborador = false, extra = "" } = {}) {
  const errores = [];
  page.on("pageerror", (e) => errores.push(String(e)));
  await page.route(SUPABASE_CDN, (r) => r.fulfill({ path: path.join(__dirname, "supabase-falso.js"), contentType: "text/javascript" }));
  await page.route(EXCEL_CDN, (r) => r.fulfill({ body: EXCEL_FALSO, contentType: "text/javascript" }));
  // En Hoy, A quién buscar y Nómina empiezan cerradas; aquí se dejan abiertas para probar su contenido.
  await page.addInitScript(() => {
    try { if (!localStorage.getItem("vital.plegables")) localStorage.setItem("vital.plegables", JSON.stringify({ "h-buscar": true, "h-nomina-caja": true })); } catch (e) { /* nada */ }
  });
  const parametros = [colaborador ? "empleado" : "", extra].filter(Boolean).join("&");
  await page.goto(`/index.html${parametros ? "?" + parametros : ""}#/${ruta}`);
  await expect(page.locator("h1")).toBeVisible();
  return errores;
}
const aviso = (page) => page.locator("#aviso");

// Abre una sección desplegable (details) por su título
const abrirSeccion = (page, titulo) => page.locator("summary", { hasText: titulo }).click();
// Abre la ficha de una empresa en Negocios · DALU
const abrirFichaEmpresa = async (page, nombre) => {
  await page.locator("#n-lista button.nombre-empresa", { hasText: nombre }).click();
  await expect(page.locator("#n-ficha")).toContainText(nombre);
};

test.describe("Hoy", () => {
  test("A quién buscar: listas desplegables de tiempo y servicio, con conteos cruzados", async ({ page }) => {
    await abrir(page, "hoy", { extra: "variosgrupos" });
    const tramo = page.locator("#h-tramo"), grupo = page.locator("#h-grupo"), lista = page.locator("#h-pendientes");
    await expect(tramo.locator("option")).toHaveText(["Todos (4)", "Hasta 30 días (3)", "1 a 3 meses (1)", "Más de 3 meses (0)"]);
    await expect(tramo).toHaveValue("recientes");
    await expect(grupo.locator("option")).toHaveText(["Todos (3)", "Antipulgas (0)", "Desparasitación (1)", "Spa (2)"]);
    await grupo.selectOption("Desparasitación");
    await expect(lista).toContainText("Rocky");
    await expect(lista).not.toContainText("Simba");
    await tramo.selectOption("todos");
    await grupo.selectOption("Antipulgas");
    await expect(lista).toContainText("Luna");
    await expect(lista).toContainText("antipulgas, 40 días tarde");
    await expect(tramo.locator("option")).toHaveText(["Todos (1)", "Hasta 30 días (0)", "1 a 3 meses (1)", "Más de 3 meses (0)"]);
    // El buscador respeta el servicio elegido
    await page.fill("#h-buscar-texto", "Simba");
    await expect(lista).toContainText("Nadie coincide");
    await page.fill("#h-buscar-texto", "");
    await grupo.selectOption("todos");
    await page.fill("#h-buscar-texto", "Simba");
    await expect(lista).toContainText("Simba");
  });

  test("A quién buscar: al tocar WhatsApp se abre el chat y la mascota sale de la lista (con Deshacer)", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await abrir(page, "hoy");
    const lista = page.locator("#h-pendientes");
    await expect(lista).toContainText("Simba");
    const [chat] = await Promise.all([
      context.waitForEvent("page"),
      lista.getByRole("button", { name: "Escribirle por WhatsApp a Ana" }).first().click(),
    ]);
    expect(chat.url()).toContain("wa.me/573001234567");
    await expect(aviso(page)).toContainText("Le escribiste a Ana: Simba salió de la lista hasta su próximo servicio.");
    await expect(lista).not.toContainText("Simba");
    await expect(lista).toContainText("Luna");
    const guardado = await page.evaluate(() => window.__T.pendientes_descartados.map((d) => d.motivo));
    expect(guardado).toEqual(["whatsapp"]);
    await expect(page.locator("#h-descartados")).toContainText("Ver los que salieron de la lista (1: 1 por WhatsApp)");
    await page.check("#h-ver-descartados");
    await expect(page.locator("#h-descartados")).toContainText("Le escribiste el");
    await page.locator("#h-descartados").getByRole("button", { name: "Volver a la lista" }).click();
    await expect(lista).toContainText("Simba");
  });

  test("A quién buscar: Deshacer después de WhatsApp la devuelve a la lista", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    await abrir(page, "hoy");
    const lista = page.locator("#h-pendientes");
    await Promise.all([context.waitForEvent("page"), lista.getByRole("button", { name: "Escribirle por WhatsApp a Ana" }).first().click()]);
    await expect(lista).not.toContainText("Simba");
    await aviso(page).getByRole("button", { name: "Deshacer" }).click();
    await expect(lista).toContainText("Simba");
  });

  test("A quién buscar: después de escribirle sigue fuera de la lista (no vuelve sola)", async ({ page }) => {
    await abrir(page, "hoy", { extra: "escritohace8" });
    await expect(page.locator("#h-pendientes")).toContainText("Simba");
    await expect(page.locator("#h-pendientes")).not.toContainText("Luna");
    await expect(page.locator("#h-descartados")).toContainText("1 por WhatsApp");
  });

  test("A quién buscar: sin el SQL v21 en la base, WhatsApp también la saca (sin motivo)", async ({ page, context }) => {
    await context.route(/wa\.me|whatsapp\.com/, (r) => r.fulfill({ body: "ok" }));
    const errores = await abrir(page, "hoy", { extra: "sinv21" });
    const lista = page.locator("#h-pendientes");
    await Promise.all([context.waitForEvent("page"), lista.getByRole("button", { name: "Escribirle por WhatsApp a Ana" }).first().click()]);
    await expect(lista).not.toContainText("Simba");
    await expect(page.locator("#h-descartados")).toContainText("Ver los que salieron de la lista (1)");
    expect(errores).toEqual([]);
  });

  test("carga sin errores y muestra las citas del día", async ({ page }) => {
    const errores = await abrir(page, "hoy");
    await expect(page.locator("#h-citas")).toContainText("Luna");
    expect(errores).toEqual([]);
  });

  test("en celular no hay desplazamiento horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, "hoy");
    await expect(page.locator("#h-citas")).toContainText("Luna");
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(1);
  });
});

test.describe("Roles", () => {
  test("el colaborador no ve Reportes ni Usuarios", async ({ page }) => {
    await abrir(page, "hoy", { colaborador: true });
    const menu = page.locator("#menu-secciones");
    await expect(menu).not.toContainText("Reportes");
    await expect(menu).not.toContainText("Usuarios");
  });

  test("si el colaborador escribe la dirección de Reportes, vuelve a Hoy", async ({ page }) => {
    await abrir(page, "reportes", { colaborador: true });
    await expect(page).toHaveURL(/#\/hoy/);
  });

  test("el colaborador ve los precios pero no los puede cambiar", async ({ page }) => {
    await abrir(page, "catalogos", { colaborador: true });
    await expect(page.locator("#cat-contenido")).toContainText("Solo el administrador puede cambiar los precios");
    await expect(page.locator("#cat-contenido input")).toHaveCount(0);
  });

  test("el colaborador ve servicios y recordatorios en modo lectura y no puede cambiar el logo", async ({ page }) => {
    await abrir(page, "catalogos", { colaborador: true });
    await page.getByRole("button", { name: "Servicios y recordatorios" }).click();
    await expect(page.locator("#cat-contenido")).toContainText("Solo el administrador puede cambiar los servicios");
    await expect(page.locator("#cat-contenido input")).toHaveCount(0);
    await page.getByRole("button", { name: "Logo del negocio" }).click();
    await expect(page.locator("#form-logo")).toBeHidden();
  });

  test("el colaborador sí puede editar guías", async ({ page }) => {
    await abrir(page, "catalogos", { colaborador: true });
    await page.getByRole("button", { name: "Guías" }).click();
    await expect(page.locator("#tabla-guias input").first()).toBeEditable();
  });
});

test.describe("Catálogos (administrador)", () => {
  test("cambiar un precio muestra Guardado", async ({ page }) => {
    await abrir(page, "catalogos");
    const precio = page.locator('#tabla-razas tr[data-id="1"] input[data-campo="precio_bano"]');
    await precio.fill("32000");
    await precio.blur();
    await expect(aviso(page)).toContainText("Guardado.");
    // El precio se guarda en la sede actual (precios por sede)
    expect(await page.evaluate(() => window.__T.precios_sede.find((p) => p.sede_id === 1 && p.raza_id === 1).precio_bano)).toBe(32000);
  });

  test("quitar una guía usa la ventana propia de confirmación", async ({ page }) => {
    await abrir(page, "catalogos");
    await page.getByRole("button", { name: "Guías" }).click();
    await page.locator("#tabla-guias [data-quitar]").first().click();
    const ventana = page.locator("#dialogo-confirmar");
    await expect(ventana).toBeVisible();
    await ventana.getByRole("button", { name: "Volver" }).click();
    await expect(page.locator("#tabla-guias tr")).toHaveCount(2);
    await page.locator("#tabla-guias [data-quitar]").first().click();
    await ventana.getByRole("button", { name: "Sí, quitar" }).click();
    await expect(aviso(page)).toContainText("Eliminado.");
    await expect(page.locator("#tabla-guias tr")).toHaveCount(1);
  });
});

test.describe("Clientes", () => {
  test("con muchas mascotas muestra de a 50, con el total y 'Ver más'", async ({ page }) => {
    await abrir(page, "clientes", { extra: "muchas" });
    const lista = page.locator("#c-lista");
    await expect(lista).toContainText("Mostrando 50 de 1.203 registros");
    await expect(lista.locator("tbody tr")).toHaveCount(50);
    await lista.getByRole("button", { name: "Ver 50 más" }).click();
    await expect(lista).toContainText("Mostrando 100 de 1.203 registros");
    await expect(lista.locator("tbody tr")).toHaveCount(100);
    // Solo se piden 50 filas por vez a la base
    const lecturas = await page.evaluate(() => window.__lecturas.filter((x) => x.t === "mascotas_resumen").map((x) => x.filas));
    expect(Math.max(...lecturas)).toBeLessThanOrEqual(50);
  });

  test("la búsqueda la hace la base: encuentra una mascota que no estaba en la primera página", async ({ page }) => {
    await abrir(page, "clientes", { extra: "muchas" });
    await expect(page.locator("#c-lista")).toContainText("1.203");
    await page.fill("#c-buscar", "Extra 1199");
    await expect(page.locator("#c-lista tbody tr")).toHaveCount(1);
    await expect(page.locator("#c-lista")).toContainText("Extra 1199");
    await expect(page.locator("#c-lista")).toContainText("1 registro");
  });

  test("ordenar y filtrar por columna también lo hace la base, sobre todas las mascotas", async ({ page }) => {
    await abrir(page, "clientes", { extra: "muchas" });
    const lista = page.locator("#c-lista");
    await expect(lista).toContainText("1.203");
    // Filtro de especie: gato (solo Simba entre 1.203)
    await lista.locator('select[data-filtro-col="1"]').selectOption("gato");
    await expect(lista.locator("tbody tr")).toHaveCount(1);
    await expect(lista).toContainText("Simba");
    await lista.getByRole("button", { name: "Limpiar filtros" }).click();
    await expect(lista).toContainText("Mostrando 50 de 1.203");
    // Orden descendente por mascota: la primera es la última del alfabeto entre TODAS
    const orden = lista.locator("button.orden", { hasText: "Mascota" });
    await orden.click(); await expect(lista.locator("tbody tr").first()).toContainText("Extra 0000");
    await orden.click(); await expect(lista.locator("tbody tr").first()).toContainText("Simba");
  });

  test("registrar una visita anterior la guarda con su fecha real", async ({ page }) => {
    await abrir(page, "clientes");
    await page.locator("#c-lista button.enlace", { hasText: "Rocky" }).click();
    await page.getByRole("button", { name: "Registrar visita anterior" }).click();
    await page.evaluate(() => elegirFecha(document.querySelector("#va-dia"), "2026-03-15"));
    await page.selectOption("#va-servicio", { label: "Baño" });
    await page.fill("#va-precio", "30000");
    await page.getByRole("button", { name: "Guardar visita" }).click();
    await expect(aviso(page)).toContainText("15/03/2026");
    await expect(page.locator("#f-historial")).toContainText("15/03/2026");
  });

  test("una visita anterior no puede tener fecha futura", async ({ page }) => {
    await abrir(page, "clientes");
    await page.locator("#c-lista button.enlace", { hasText: "Rocky" }).click();
    await page.getByRole("button", { name: "Registrar visita anterior" }).click();
    await page.evaluate(() => elegirFecha(document.querySelector("#va-dia"), sumarDias(hoyISO(), 3)));
    await page.getByRole("button", { name: "Guardar visita" }).click();
    await expect(page.locator("#va-error")).toContainText("no puede ser futura");
  });
});

test.describe("Calendario", () => {
  test("se maneja con el teclado", async ({ page }) => {
    await abrir(page, "agendar");
    const dia = await page.evaluate(() => document.querySelector("#a-dia").value || hoyISO());
    await page.locator("#a-dia + button.campo-fecha").click();
    await expect(page.locator(".calendario")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const esperado = await page.evaluate((d) => sumarDias(d, 8), dia);
    await expect(page.locator("#a-dia")).toHaveValue(esperado);
  });
});

test.describe("Videos (oculto)", () => {
  test("Videos no aparece en el menú ni en la entrada, y su dirección lleva a Hoy", async ({ page }) => {
    await abrir(page, "hoy");
    await expect(page.locator("#menu-secciones")).not.toContainText("Videos");
    await page.goto("/index.html#/videos");
    await expect(page.locator("#h-saludo")).toBeVisible(); // la pantalla Hoy abre con el saludo
  });

  test("la entrada ya no tiene el enlace a videos", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinsesion" });
    await expect(page.getByText("Ver videos de productos")).toHaveCount(0);
  });
});

test.describe("Reportes", () => {
  test("ya no muestra la sección de respaldo de la base de datos", async ({ page }) => {
    await abrir(page, "reportes");
    await expect(page.locator("#rep-resultado")).toContainText("hiciste");
    await expect(page.getByText("Respaldo de la base de datos")).toHaveCount(0);
    await expect(page.locator("#rep-respaldo")).toHaveCount(0);
  });
});

test.describe("Multinegocio", () => {
  test("sin sesión, la entrada muestra el negocio de la dirección", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinsesion&negocio=vet-norte" });
    await expect(page.locator(".acceso-marca h1")).toHaveText("Vet Norte");
    await expect(page).toHaveTitle("Vet Norte · DALU Vital");
  });

  test("con sesión, Usuarios solo lista personas de mi negocio", async ({ page }) => {
    await abrir(page, "usuarios");
    await expect(page.locator("#u-lista")).toContainText("Andrés");
    await expect(page.locator("#u-lista")).not.toContainText("Laura");
  });

  test("DALU tampoco ve en Usuarios a personas de otros negocios", async ({ page }) => {
    await abrir(page, "usuarios", { extra: "dalu" });
    await expect(page.locator("#u-lista")).toContainText("Andrés");
    await expect(page.locator("#u-lista")).not.toContainText("Laura");
  });

  test("el administrador invita por correo a su negocio", async ({ page }) => {
    await abrir(page, "usuarios");
    await page.fill("#i-correo", "Nueva@Correo.co");
    await page.selectOption("#i-rol", "administrador");
    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    await expect(page.locator("#dialogo h2")).toContainText("Invitación lista");
    const llamada = await page.evaluate(() => window.__log.find((x) => x[0] === "rpc" && x[1] === "invitar_usuario"));
    expect(llamada[2]).toEqual({ p_correo: "nueva@correo.co", p_rol: "administrador" });
    await expect(page.locator("#u-invitaciones")).toContainText("nueva@correo.co");
  });

  test("crear cuenta sin invitación muestra un mensaje claro", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinsesion" });
    await page.getByRole("button", { name: /Crea tu cuenta/ }).click();
    await page.fill("#cc-nombre", "Pedro");
    await page.fill("#cc-correo", "pedro@x.co");
    await page.fill("#cc-clave", "secreta123");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.locator("#cc-error")).toContainText("no tiene invitación");
  });

  test("el menú Negocios solo aparece para DALU", async ({ page }) => {
    await abrir(page, "hoy");
    await expect(page.locator("#menu-secciones")).not.toContainText("Negocios");
    await page.goto("/index.html#/negocios");
    await expect(page).toHaveURL(/#\/hoy/);
  });

  test("DALU crea un negocio con su enlace y la invitación del administrador", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await expect(page.locator("#n-lista")).toContainText("Vet Norte");
    await abrirSeccion(page, "Crear una empresa");
    await page.fill("#nn-nombre", "Veterinaria San Roque");
    await expect(page.locator("#nn-slug")).toHaveValue("veterinaria-san-roque");
    await page.fill("#nn-correo", "admin@sanroque.co");
    await page.getByRole("button", { name: "Crear negocio" }).click();
    await expect(page.locator("#dialogo")).toContainText("/veterinaria-san-roque");
    await expect(page.locator("#dialogo a", { hasText: "WhatsApp" })).toHaveAttribute("href", /wa\.me.*admin%40sanroque\.co/);
    const llamada = await page.evaluate(() => window.__log.find((x) => x[0] === "rpc" && x[1] === "crear_negocio"));
    expect(llamada[2]).toMatchObject({ p_nombre: "Veterinaria San Roque", p_slug: "veterinaria-san-roque", p_correo_admin: "admin@sanroque.co", p_plan: "basico" });
  });

  test("un usuario sin negocio ve el aviso y no el panel", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinnegocio" });
    await expect(page.locator("h1")).toHaveText("Tu usuario aún no tiene negocio");
    await expect(page.locator("#menu-secciones")).toHaveCount(0);
  });

  test("el logo se sube a la carpeta del negocio", async ({ page }) => {
    await abrir(page, "catalogos");
    await page.getByRole("button", { name: "Logo del negocio" }).click();
    await page.setInputFiles("#l-archivo", { name: "logo.png", mimeType: "image/png", buffer: Buffer.from("png") });
    await page.getByRole("button", { name: "Subir logo" }).click();
    await expect(aviso(page)).toContainText("Logo actualizado");
    const subida = await page.evaluate(() => window.__log.find((x) => x[0] === "upload"));
    expect(subida[2]).toMatch(/^1\/logo-\d+\.png$/);
  });
});

test.describe("Suscripción y pagos", () => {
  test("el administrador ve su plan, renovación y lo logrado, sin valores pasados ni sumas", async ({ page }) => {
    await abrir(page, "suscripcion");
    await expect(page.locator("#s-estado-pago")).toHaveText("Al día");
    await expect(page.locator("#s-estado")).toContainText("Premium");
    await expect(page.locator("#s-desde")).toHaveText("Cliente desde octubre de 2026");
    await expect(page.locator("#s-plan li.si")).toHaveCount(8);
    await expect(page.locator("#s-plan li.no")).toHaveCount(0);
    const proximo = await page.evaluate(() => window.__T.pagos[1].proximo_pago);
    await expect(page.locator("#s-proximo")).toHaveText(await page.evaluate((f) => fechaPago(f), proximo));
    await expect(page.locator("#s-valor")).toHaveText("Valor: $180.000");
    await expect(page.locator("#s-gracias")).toHaveCount(0);
    await expect(page.locator("#s-resumen")).toContainText("42 citas");
    await expect(page.locator("#s-resumen")).toContainText("24 mascotas regresaron");
    await expect(page.locator("#s-mes")).toContainText("6 mascotas llegaron por primera vez");
    const texto = await page.locator("body").innerText();
    expect(texto).not.toMatch(/Total pagado|\$95\.000|Septiembre 2026|Octubre 2026|Vet Norte|Último pago/);
    expect(await page.evaluate(() => window.__log.filter((x) => x[1] === "pagos").length)).toBe(0);
  });

  test("después de pagar: agradece y confirma el pago", async ({ page }) => {
    await abrir(page, "suscripcion", { extra: "pagoreciente" });
    await expect(page.locator("#s-gracias")).toContainText("Recibimos tu pago");
    await expect(page.locator("#s-gracias")).not.toContainText("Gracias");
  });

  test("renovación pendiente es amable (amarilla) y vencida es roja", async ({ page }) => {
    await abrir(page, "suscripcion", { extra: "pagopendiente" });
    await expect(page.locator("#s-estado-pago")).toHaveText("Renovación pendiente");
    await expect(page.locator("#s-estado-pago")).not.toHaveClass(/atrasada/);
    await expect(page.locator("#s-estado")).toContainText("Si ya pagaste, avísanos");
    await page.goto("/index.html?pagovencido#/suscripcion");
    await expect(page.locator("#s-estado-pago")).toHaveText("Renovación vencida");
    await expect(page.locator("#s-estado-pago")).toHaveClass(/atrasada/);
  });

  test("cómo pagar: medios de pago, copiar número y avisar por WhatsApp", async ({ page }) => {
    await abrir(page, "suscripcion");
    await expect(page.locator("#s-pagar")).toContainText("Nequi 311 212 1501");
    await expect(page.locator("#s-pagar")).toContainText("Daviplata 311 212 1501");
    const ya = decodeURIComponent(await page.locator("#s-ya-pague").getAttribute("href"));
    expect(ya).toContain("wa.me/573223050787");
    expect(ya).toContain("Hola, DALU. Soy Jessica de Pet Garden. Ya pagué la renovación");
    expect(ya).not.toContain("👋");
    expect(ya).toContain("Pet Garden");
  });

  test("comparador de planes: marca el tuyo y ofrece subir", async ({ page }) => {
    await abrir(page, "suscripcion", { extra: "basico" });
    const tabla = page.locator("#s-comparar");
    await expect(tabla.locator("th.plan-actual")).toContainText("Esencial");
    await expect(tabla.locator("th.plan-actual")).toContainText("Tu plan");
    await expect(tabla).toContainText("$120.000");
    await expect(tabla.locator("[data-quiero]")).toHaveCount(2);
    await expect(page.locator("#s-plan li.no")).toHaveCount(1);
    await expect(page.locator("#s-plan li.no")).toContainText("Historia clínica");
    await expect(page.locator("#s-plan li.no")).toContainText("(no incluido)");
    const quiero = decodeURIComponent(await tabla.locator('[data-quiero="premium"]').getAttribute("href"));
    expect(quiero).toContain("pasar al plan Premium");
  });

  test("comparador: no ofrece planes más baratos y en Premium no aparece", async ({ page }) => {
    await abrir(page, "suscripcion");
    await expect(page.locator("#s-estado")).toContainText("Premium");
    await expect(page.locator("#s-comparar")).toBeHidden();
    await expect(page.locator("body")).not.toContainText("$80.000");
  });

  test("mes vacío: mensaje de ánimo en vez de ceros", async ({ page }) => {
    await abrir(page, "suscripcion", { extra: "mesvacio" });
    await expect(page.locator("#s-mes")).toContainText("Tu mes apenas empieza");
    await expect(page.locator("#s-resumen")).toHaveCount(0);
  });

  test("Hoy: aviso de renovación 1 día antes, solo al administrador, y se puede cerrar", async ({ page }) => {
    await abrir(page, "hoy", { extra: "renuevapronto" });
    await expect(page.locator("#h-renovacion")).toContainText("Mañana");
    await page.locator("#h-renovacion-cerrar").click();
    await expect(page.locator("#h-renovacion")).toBeEmpty();
    await page.reload();
    await expect(page.locator("#h-saludo")).toBeVisible(); // la pantalla Hoy abre con el saludo
    await page.waitForTimeout(500);
    await expect(page.locator("#h-renovacion")).toBeEmpty();
  });

  test("Hoy: sin aviso cuando falta más de 3 días o para el colaborador", async ({ page }) => {
    await abrir(page, "hoy");
    await page.waitForTimeout(500);
    await expect(page.locator("#h-renovacion")).toBeEmpty();
    await page.goto("/index.html?empleado&renuevapronto#/hoy");
    await expect(page.locator("#h-saludo")).toBeVisible(); // la pantalla Hoy abre con el saludo
    await page.waitForTimeout(500);
    await expect(page.locator("#h-renovacion")).toBeEmpty();
  });

  test("estado según los días que faltan", async ({ page }) => {
    await abrir(page, "hoy");
    const r = await page.evaluate(() => [estadoPago(null).texto, estadoPago(masUnMes(hoyISO())).texto,
      estadoPago(hoyISO()).texto, estadoPago("2000-01-01").texto, masUnMes("2026-01-31"), masUnMes("2026-12-04")]);
    expect(r).toEqual(["Sin pagos registrados", "Al día", "Se renueva hoy", "Renovación vencida", "2026-02-28", "2027-01-04"]);
  });

  test("el colaborador no ve Suscripción", async ({ page }) => {
    await abrir(page, "hoy", { colaborador: true });
    await expect(page.locator("#menu-secciones")).not.toContainText("Suscripción");
    await page.goto("/index.html?empleado#/suscripcion");
    await expect(page).toHaveURL(/#\/hoy/);
  });

  test("DALU registra un pago: sugiere el próximo pago y el valor del plan", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await expect(page.locator("#n-lista")).toContainText("Renovación vencida");
    await abrirFichaEmpresa(page, "Vet Norte");
    await expect(page.locator("#f-pagos")).toContainText("Pago de Vet Norte");
    await expect(page.locator("#f-pagos")).not.toContainText("Octubre 2026");
    const esperado = await page.evaluate(() => masUnMes(window.__T.pagos[2].proximo_pago));
    await expect(page.locator("#np-proximo")).toHaveValue(esperado);
    await expect(page.locator("#np-valor")).toHaveValue("80000");
    await page.fill("#np-nota", "Noviembre 2026");
    await page.getByRole("button", { name: "Registrar pago" }).click();
    await expect(aviso(page)).toContainText("registrado para Vet Norte");
    const pago = await page.evaluate(() => window.__T.pagos.find((p) => p.nota === "Noviembre 2026"));
    expect(pago).toMatchObject({ negocio_id: 2, valor: 80000, proximo_pago: esperado });
    await expect(page.locator("#n-lista")).not.toContainText("Renovación vencida");
  });

  test("DALU no puede registrar un próximo pago anterior al pago", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirFichaEmpresa(page, "Vet Norte");
    await page.evaluate(() => fijarFecha(document.querySelector("#np-proximo"), "2000-01-01"));
    await page.getByRole("button", { name: "Registrar pago" }).click();
    await expect(page.locator("#np-error")).toContainText("después de la fecha del pago");
  });

  test("DALU cambia el nombre de un plan", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirSeccion(page, "Planes");
    const nombre = page.getByLabel("Nombre del plan Esencial");
    await nombre.fill("Inicial");
    await nombre.dispatchEvent("change");
    await expect(aviso(page)).toContainText("Plan actualizado");
    expect(await page.evaluate(() => window.__T.planes.find((p) => p.id === "basico").nombre)).toBe("Inicial");
  });

  test("Panel DALU: resumen arriba e información de cada empresa en la lista", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await expect(page.locator("#n-resumen")).toContainText("2 empresas activas");
    await expect(page.locator("#n-resumen")).toContainText("Esperas $260.000 al mes");
    await expect(page.locator("#n-resumen")).toContainText("1 renovación pendiente");
    await expect(page.locator("#n-lista")).toContainText("52 servicios este mes");
    await expect(page.locator("#n-lista")).toContainText("Último ingreso: hoy");
    await expect(page.locator("#n-ficha")).toBeHidden();
  });

  test("Panel DALU: la ficha muestra usuarios, invitaciones y el histórico de pagos de la empresa", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirFichaEmpresa(page, "Pet Garden");
    const ficha = page.locator("#n-ficha");
    await expect(ficha).toContainText("Premium");
    await expect(ficha).toContainText("Clientes120");
    await expect(page.locator("#f-usuarios")).toContainText("andres@x.co");
    await expect(page.locator("#f-usuarios")).toContainText("hace");
    await expect(page.locator("#f-pagos tbody tr")).toHaveCount(2);
    await expect(page.locator("#f-pagos")).toContainText("Septiembre 2026");
    await expect(page.locator("#f-pagos")).not.toContainText("Vet Norte");
    await expect(ficha).toContainText("$160.000");
    await page.locator("#f-cerrar").click();
    await expect(page.locator("#n-ficha")).toBeHidden();
  });

  test("Panel DALU: invitar desde la ficha y ver la invitación pendiente", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirFichaEmpresa(page, "Vet Norte");
    await expect(page.locator("#f-invitaciones")).toContainText("nuevo@vetnorte.co");
    await page.fill("#ni-correo", "recepcion@vetnorte.co");
    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    await expect(page.locator("#dialogo h2")).toContainText("Invitación lista para Vet Norte");
    const llamada = await page.evaluate(() => window.__log.find((x) => x[0] === "rpc" && x[1] === "invitar_usuario"));
    expect(llamada[2]).toMatchObject({ p_correo: "recepcion@vetnorte.co", p_negocio_id: 2 });
  });

  test("Panel DALU: todos los pagos con totales en su sección", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirSeccion(page, "Todos los pagos");
    await expect(page.locator("#np-lista tbody tr")).toHaveCount(3);
    await expect(page.locator("#np-totales")).toContainText("Total recibido $255.000");
  });

  test("DALU cambia el precio mensual de un plan", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirSeccion(page, "Planes");
    const precio = page.getByLabel("Precio mensual del plan Premium");
    await precio.fill("200000");
    await precio.dispatchEvent("change");
    await expect(aviso(page)).toContainText("Plan actualizado");
    expect(await page.evaluate(() => window.__T.planes.find((p) => p.id === "premium").precio_mensual)).toBe(200000);
  });
});

test.describe("Versión nueva", () => {
  test("avisa y ofrece recargar cuando se publica una versión nueva", async ({ page }) => {
    await abrir(page, "hoy");
    expect(await page.evaluate(() => VERSION_CARGADA)).toMatch(/^\d+$/);
    // Misma versión: no avisa
    await page.evaluate(() => revisarVersionNueva());
    await expect(page.locator("#aviso")).not.toContainText("versión nueva");
    // Se publica otra versión
    await page.route(/buscar-version=/, (r) => r.fulfill({ body: '<script src="app.js?v=2099010101"></script>', contentType: "text/html" }));
    await page.evaluate(() => revisarVersionNueva());
    await expect(page.locator("#aviso")).toContainText("Hay una versión nueva");
    await expect(page.locator("#aviso button")).toHaveText("Recargar");
  });
});

test.describe("Ronda 2: enlaces, invitaciones, roles y reportes", () => {
  test("el enlace corto /vet-norte llega a ese negocio (vía 404.html)", async ({ page }) => {
    await page.route("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js",
      (r) => r.fulfill({ path: require("path").join(__dirname, "supabase-falso.js"), contentType: "text/javascript" }));
    // GitHub muestra 404.html en /vet-norte, que vuelve a la página principal con ese negocio.
    // (En las pruebas hay una sesión de Pet Garden abierta, por eso aparece el aviso de otro negocio.)
    await page.goto("/vet-norte#/hoy");
    await expect(page.locator("#dialogo")).toContainText("Este enlace es de Vet Norte");
  });

  test("?negocio= también funciona y se cambia por la dirección corta", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinsesion&negocio=vet-norte" });
    await expect(page.locator(".acceso-marca h1")).toHaveText("Vet Norte");
    expect(new URL(page.url()).pathname).toBe("/vet-norte");
  });

  test("con sesión de Pet Garden, el enlace de otro negocio avisa y no muestra sus datos", async ({ page }) => {
    await abrir(page, "hoy", { extra: "negocio=vet-norte" });
    await expect(page.locator("#dialogo")).toContainText("Este enlace es de Vet Norte");
    await expect(page.locator("#dialogo")).toContainText("solo puedes ver Pet Garden");
    await page.getByRole("button", { name: "Seguir en Pet Garden" }).click();
    await expect(page.locator(".marca-lateral").first()).toContainText("Pet Garden");
    expect(new URL(page.url()).pathname).toBe("/petgarden");
  });

  test("Usuarios: los roles se ven con un botón (sin tabla fija)", async ({ page }) => {
    await abrir(page, "usuarios");
    await expect(page.locator("#pantalla .tabla-permisos")).toHaveCount(0);
    await page.getByRole("button", { name: "Ver qué puede hacer cada rol" }).click();
    await expect(page.locator("#dialogo .tabla-permisos")).toContainText("Reportes, Excel y respaldo");
  });

  test("invitar abre el mensaje para enviar y se puede reenviar", async ({ page }) => {
    await abrir(page, "usuarios");
    await page.fill("#i-correo", "nueva@correo.co");
    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    await expect(page.locator("#dialogo")).toContainText("nueva@correo.co");
    await expect(page.locator("#dialogo .mensaje-invitacion")).toContainText("/petgarden");
    await expect(page.locator("#dialogo a", { hasText: "Enviar por correo" })).toHaveAttribute("href", /^mailto:nueva%40correo\.co/);
    await page.getByRole("button", { name: "Listo" }).click();
    await page.locator("[data-reenviar='nueva@correo.co']").click();
    await expect(page.locator("#dialogo h2")).toHaveText("Reenviar la invitación");
  });

  test("Reportes: las tablas largas empiezan cerradas y se abren con encabezado fijo", async ({ page }) => {
    await abrir(page, "reportes");
    const duenos = page.locator('details[data-tabla="rep-clientes"]');
    await expect(duenos).toBeVisible();
    await expect(duenos).not.toHaveAttribute("open", "");
    await duenos.locator("summary").click();
    await expect(duenos.locator("table.interactiva")).toBeVisible();
    const fijo = await duenos.locator("thead").evaluate((t) => getComputedStyle(t).position);
    expect(fijo).toBe("sticky");
  });
});

test.describe("Sedes y planes", () => {
  test("con una sola sede no hay selector y la cita se agenda en esa sede", async ({ page }) => {
    await abrir(page, "agendar");
    await expect(page.locator("#sede-actual")).toHaveCount(0);
    await expect(page.locator(".sede-actual")).toContainText("Sede principal");
    await page.fill("#a-mascota", "Toby");
    await page.fill("#a-telefono", "3209998877");
    await page.fill("#a-dueno", "Marta");
    await page.getByRole("button", { name: "Agendar cita" }).click();
    const llamada = await page.evaluate(() => window.__log.find((x) => x[0] === "rpc" && x[1] === "registrar_cita"));
    expect(llamada[2].p_sede_id).toBe(1);
  });

  test("con dos sedes se elige la sede arriba y la agenda cambia", async ({ page }) => {
    await abrir(page, "hoy", { extra: "dossedes" });
    await expect(page.locator("#h-citas")).toContainText("Luna");
    await page.selectOption("#sede-actual", { label: "Sede Norte" });
    await expect(aviso(page)).toContainText("Estás en Sede Norte");
    await expect(page.locator("#h-citas")).toContainText("No tienes citas para hoy");
    await page.goto("/index.html?dossedes#/agendar");
    await expect(page.locator("#sede-actual")).toHaveValue("2"); // se recuerda la sede elegida
    await expect(page.locator("h1")).toContainText("Sede Norte");
  });

  test("el colaborador solo ve sus sedes (sin selector si tiene una)", async ({ page }) => {
    await abrir(page, "hoy", { colaborador: true, extra: "dossedes" });
    await expect(page.locator("#sede-actual")).toHaveCount(0);
    await expect(page.locator(".sede-actual")).toContainText("Sede principal");
    await expect(page.locator("#menu-secciones")).not.toContainText("Sedes");
  });

  test("Catálogos: cada sede tiene sus propios precios", async ({ page }) => {
    await abrir(page, "catalogos", { extra: "dossedes" });
    await page.selectOption("#cat-sede", { label: "Sede Norte" });
    const precio = page.locator('#tabla-razas tr[data-id="1"] input[data-campo="precio_bano"]');
    await expect(precio).toHaveValue("30000");
    await precio.fill("45000");
    await precio.blur();
    await expect(aviso(page)).toContainText("Guardado.");
    const precios = await page.evaluate(() => window.__T.precios_sede.filter((p) => p.raza_id === 1).map((p) => [p.sede_id, p.precio_bano]));
    expect(precios).toEqual([[1, 30000], [2, 45000]]);
  });

  test("Sedes: el administrador agrega una sede dentro de su plan", async ({ page }) => {
    await abrir(page, "sedes");
    await expect(page.locator("#sd-plan")).toContainText("Premium");
    await page.fill("#sd-nombre", "Sede Sur");
    await page.getByRole("button", { name: "Agregar sede" }).click();
    await expect(aviso(page)).toContainText("Sede Sur quedó creada");
    await expect(page.locator('#sd-lista input[value="Sede Sur"]')).toHaveCount(1);
    await expect(page.locator("#sd-lista")).not.toContainText("Pausada");
  });

  test("Sedes: el plan Esencial no deja agregar otra sede", async ({ page }) => {
    await abrir(page, "sedes", { extra: "basico" });
    await expect(page.locator("#sd-plan")).toContainText("permite 1 sede");
    await expect(page.getByRole("button", { name: "Agregar sede" })).toBeDisabled();
    await expect(page.locator("#sd-lleno")).toBeVisible();
    await expect(page.locator("#sd-lleno")).toContainText("Con Profesional tienes hasta 2");
    const enlace = await page.locator("#sd-lleno a[data-mejorar-plan]").getAttribute("href");
    expect(decodeURIComponent(enlace)).toContain("wa.me/573223050787");
    expect(decodeURIComponent(enlace)).toContain("pasar al plan Profesional");
  });

  test("Usuarios: se invita eligiendo sedes y se ve el uso del plan", async ({ page }) => {
    await abrir(page, "usuarios", { extra: "dossedes" });
    await expect(page.locator("#u-uso")).toContainText("2 de 20");
    await page.fill("#i-correo", "norte@correo.co");
    await page.locator('input[name="i-sede"][value="1"]').uncheck();
    await page.locator('input[name="i-sede"][value="2"]').check();
    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    await expect(page.locator("#dialogo h2")).toContainText("Invitación lista");
    const llamada = await page.evaluate(() => window.__log.find((x) => x[0] === "rpc" && x[1] === "invitar_usuario"));
    expect(llamada[2]).toMatchObject({ p_correo: "norte@correo.co", p_rol: "empleado", p_sedes: [2] });
  });

  test("Usuarios: el plan Esencial se llena en 3 usuarios", async ({ page }) => {
    await abrir(page, "usuarios", { extra: "basico" });
    await page.fill("#i-correo", "tercera@correo.co");
    await page.getByRole("button", { name: "Invitar", exact: true }).click();
    await page.getByRole("button", { name: "Listo" }).click();
    await expect(page.locator("#u-uso")).toContainText("3 de 3");
    await expect(page.getByRole("button", { name: "Invitar", exact: true })).toBeDisabled();
    await expect(page.locator("#u-lleno")).toContainText("Con Profesional tienes hasta 8");
    await expect(page.locator("#u-lleno a[data-mejorar-plan]")).toHaveText("Quiero mejorar mi plan");
  });

  test("Usuarios: cambiar las sedes de un colaborador", async ({ page }) => {
    await abrir(page, "usuarios", { extra: "dossedes" });
    await page.locator('[data-sedes="u2"]').click();
    await page.locator('input[name="eu-sede"][value="2"]').check();
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(aviso(page)).toContainText("Sedes de Andrés actualizadas");
    const sedes = await page.evaluate(() => window.__T.usuarios_sedes.filter((x) => x.usuario_id === "u2").map((x) => x.sede_id).sort());
    expect(sedes).toEqual([1, 2]);
  });

  test("un plan sin recordatorios oculta «A quién buscar»", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinrecordatorios" });
    await expect(page.locator("#h-citas")).toContainText("Luna");
    await expect(page.getByText("A quién buscar hoy")).toHaveCount(0);
  });

  test("un plan sin reportes oculta Reportes", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinreportes" });
    await expect(page.locator("#menu-secciones")).not.toContainText("Reportes");
    await page.goto("/index.html?sinreportes#/reportes");
    await expect(page).toHaveURL(/#\/hoy/);
    await expect(aviso(page)).toContainText("no está incluida en tu plan");
  });

  test("empresa finalizada: sin panel, con su correo y la razón", async ({ page }) => {
    await abrir(page, "hoy", { extra: "pausado" });
    await expect(page.locator("h1")).toHaveText("Pet Garden ya no tiene acceso");
    await expect(page.locator(".sin-acceso")).toContainText("Entraste como");
    await expect(page.locator(".sin-acceso")).toContainText("finalizado");
    await expect(page.locator("#menu-secciones")).toHaveCount(0);
  });

  test("Suscripción muestra el plan y sus límites", async ({ page }) => {
    await abrir(page, "suscripcion");
    await expect(page.locator("#s-estado")).toContainText("Premium");
    await expect(page.locator("#s-plan")).toContainText("Hasta 5 sedes");
    await expect(page.locator("#s-plan")).toContainText("usas 1");
  });

  test("DALU cambia el plan de una empresa y edita los límites de un plan", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await expect(page.locator("#n-lista")).toContainText("1/5 sedes");
    await abrirFichaEmpresa(page, "Vet Norte");
    await page.selectOption("#f-plan", "profesional");
    await page.getByRole("button", { name: "Sí, cambiar" }).click();
    await expect(aviso(page)).toContainText("Vet Norte quedó en el plan Profesional");
    expect(await page.evaluate(() => window.__T.negocios.find((n) => n.id === 2).plan_id)).toBe("profesional");
    await abrirSeccion(page, "Planes");
    const usuariosBasico = page.locator('#np-planes input[data-plan-id="basico"][data-campo="max_usuarios"]');
    await usuariosBasico.fill("4");
    await usuariosBasico.blur();
    await expect(aviso(page)).toContainText("Plan actualizado");
    expect(await page.evaluate(() => window.__T.planes.find((p) => p.id === "basico").max_usuarios)).toBe(4);
  });
});

test.describe("Arreglos de la ronda E2E (B02–B11)", () => {
  test("B02: A quién buscar no muestra mascotas que ya tienen cita del mismo grupo", async ({ page }) => {
    await abrir(page, "hoy", { extra: "conagendada" });
    await expect(page.locator("#h-pendientes")).toContainText("Luna");
    await expect(page.locator("#h-pendientes")).not.toContainText("Simba");
  });

  test("B03: las fechas con hora se muestran en el día de Bogotá", async ({ page }) => {
    await abrir(page, "hoy");
    expect(await page.evaluate(() => fechaCorta("2026-10-29T03:50:00Z"))).toBe("28/10/2026");
    expect(await page.evaluate(() => fechaCorta("2026-10-29"))).toBe("29/10/2026");
  });

  test("B04: los mensajes de la base se muestran sin «Detalle técnico»", async ({ page }) => {
    await abrir(page, "hoy");
    const mensajes = await page.evaluate(() => [
      "Ese teléfono ya pertenece a otro cliente.", "El segundo teléfono no puede ser igual al primero.",
      "La fecha de la visita anterior no puede ser futura.", "No tienes acceso a esa sede.",
      "Tu plan permite 1 sede(s). Para agregar más, cambia de plan con DALU.",
    ].map((m) => mensajeError({ message: m })));
    mensajes.forEach((m) => expect(m).not.toContain("Detalle técnico"));
    expect(mensajes[0]).toBe("Ese teléfono ya pertenece a otro cliente.");
  });

  test("B05: Catálogos muestra los precios de la sede elegida arriba", async ({ page }) => {
    await abrir(page, "catalogos", { extra: "dossedes" });
    await page.selectOption("#cat-sede", { label: "Sede Norte" });
    await page.selectOption("#sede-actual", { label: "Sede principal" });
    await page.goto("/index.html?dossedes#/hoy");
    await page.goto("/index.html?dossedes#/catalogos");
    await expect(page.locator("#cat-sede")).toHaveValue("1");
    await page.selectOption("#sede-actual", { label: "Sede Norte" });
    await expect(page.locator("#cat-sede")).toHaveValue("2");
  });

  test("B06: el selector de arriba se actualiza al agregar y renombrar una sede", async ({ page }) => {
    await abrir(page, "sedes");
    await expect(page.locator("#sede-actual")).toHaveCount(0);
    await page.fill("#sd-nombre", "Sede Sur");
    await page.getByRole("button", { name: "Agregar sede" }).click();
    await expect(aviso(page)).toContainText("Sede Sur quedó creada");
    await expect(page.locator("#sede-actual option")).toHaveText(["Sede principal", "Sede Sur"]);
    const nombre = page.locator('#sd-lista input[value="Sede Sur"]');
    await nombre.fill("Sede Sur 2");
    await nombre.blur();
    await expect(aviso(page)).toContainText("Guardado.");
    await expect(page.locator("#sede-actual option")).toHaveText(["Sede principal", "Sede Sur 2"]);
  });

  test("B07: en celular el selector de sede se lee completo", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await abrir(page, "hoy", { extra: "dossedes" });
    const medida = await page.locator("#sede-actual").evaluate((s) => ({ ancho: s.clientWidth, texto: s.scrollWidth }));
    expect(medida.ancho).toBeGreaterThan(150);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test("B08: la tabla de roles habla de Sedes y no de Videos", async ({ page }) => {
    await abrir(page, "usuarios");
    await page.getByRole("button", { name: "Ver qué puede hacer cada rol" }).click();
    const tabla = page.locator(".tabla-permisos");
    await expect(tabla).toContainText("Sedes");
    await expect(tabla).toContainText("Solo sus sedes");
    await expect(tabla).not.toContainText("videos");
  });

  test("B10: al editar una cita y cambiar el servicio se propone su precio", async ({ page }) => {
    await abrir(page, "agenda");
    await page.locator('[data-menu="100"]').first().click();
    await page.getByRole("menuitem", { name: "Editar cita" }).click();
    await page.selectOption("#e-servicio", { label: "Corte y baño" });
    await expect(page.locator("#e-precio")).toHaveValue("65000");
    await expect(page.locator("#e-sugerido")).toContainText("$65.000");
  });

  test("B10: si ya escribiste el precio a mano, no se cambia", async ({ page }) => {
    await abrir(page, "agenda");
    await page.locator('[data-menu="100"]').first().click();
    await page.getByRole("menuitem", { name: "Editar cita" }).click();
    await page.fill("#e-precio", "50000");
    await page.selectOption("#e-servicio", { label: "Corte y baño" });
    await page.waitForTimeout(300);
    await expect(page.locator("#e-precio")).toHaveValue("50000");
  });

  test("B09: terminar una cita de un día futuro pide confirmar y la mueve a hoy", async ({ page }) => {
    await abrir(page, "agenda");
    const futura = new Date(Date.now() + 3 * 86400000).toISOString();
    await page.evaluate((f) => abrirTerminarCita({ id: 100, mascota_id: 1, mascota: "Luna", servicio: "Corte", fecha_hora: f, precio_acordado: 30000 }), futura);
    await expect(page.locator(".aviso-futura")).toContainText("se moverá a hoy");
    await page.getByRole("button", { name: "Marcar como realizada" }).click();
    await expect(page.locator("#form-terminar")).toBeVisible(); // sin confirmar no se guarda
    await page.check("#t-confirmar-hoy");
    await page.getByRole("button", { name: "Marcar como realizada" }).click();
    await expect(page.locator("#form-terminar")).toHaveCount(0);
    const guardado = await page.evaluate(() => window.__log.filter((l) => l[0] === "update" && l[1] === "citas").pop()[2]);
    expect(guardado.estado).toBe("realizada");
    const dia = (f) => new Date(f).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
    expect(dia(guardado.fecha_hora)).toBe(dia(new Date()));
  });

  test("B09: una cita de hoy se termina sin aviso y sin cambiar su fecha", async ({ page }) => {
    await abrir(page, "agenda");
    await page.evaluate(() => abrirTerminarCita({ id: 100, mascota_id: 1, mascota: "Luna", servicio: "Corte", fecha_hora: new Date().toISOString(), precio_acordado: 30000 }));
    await expect(page.locator(".aviso-futura")).toHaveCount(0);
    await page.getByRole("button", { name: "Marcar como realizada" }).click();
    await expect(page.locator("#form-terminar")).toHaveCount(0);
    const guardado = await page.evaluate(() => window.__log.filter((l) => l[0] === "update" && l[1] === "citas").pop()[2]);
    expect(guardado.fecha_hora).toBeUndefined();
  });

  test("B11: en un portátil (1280 px) la tabla de Clientes no se corta", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await abrir(page, "clientes");
    await expect(page.locator("#c-lista table")).toBeVisible();
    const medida = await page.locator("#c-lista").evaluate((c) => ({ visible: c.clientWidth, contenido: c.scrollWidth }));
    expect(medida.contenido).toBeLessThanOrEqual(medida.visible + 1);
  });
});

test.describe("v19 · Estados de empresa, avisos de pago e invitaciones", () => {
  test("pausa: aviso para todos, sin Agendar ni Terminar, y la base no deja escribir", async ({ page }) => {
    await abrir(page, "hoy", { extra: "pausa" });
    await expect(page.locator(".aviso-pausa")).toContainText("está en pausa");
    await expect(page.locator(".lateral nav a", { hasText: "Agendar" })).toHaveCount(0);
    await expect(page.locator("#h-citas [data-terminar]")).toBeHidden();
    await page.goto("/index.html?empleado&pausa#/agenda");
    await expect(page.locator(".aviso-pausa")).toContainText("está en pausa");
  });

  test("pausa: si intenta guardar algo ve el mensaje claro", async ({ page }) => {
    await abrir(page, "catalogos", { extra: "pausa" });
    const r = await page.evaluate(async () => { try { await q(db.from("guias").insert({ nombre: "X" })); return "sin error"; } catch (e) { return mensajeError(e); } });
    expect(r).toContain("Tu empresa está en pausa");
  });

  for (const [extra, texto] of [["pagomanana", "Mañana"], ["pagohoy", "Hoy se renueva"], ["pagodia2", "hace 2 días"], ["pagodia4", "último día"], ["pagovencido", "vencida"]]) {
    test(`aviso de pago (${extra})`, async ({ page }) => {
      await abrir(page, "hoy", { extra });
      await expect(page.locator("#h-renovacion")).toContainText(texto);
    });
  }

  test("a 3 días de renovar todavía no hay aviso", async ({ page }) => {
    await abrir(page, "hoy");
    await page.waitForTimeout(400);
    await expect(page.locator("#h-renovacion")).toBeEmpty();
  });

  test("DALU cambia el estado de una empresa desde la ficha", async ({ page }) => {
    await abrir(page, "negocios", { extra: "dalu" });
    await abrirFichaEmpresa(page, "Vet Norte");
    await page.selectOption("#f-estado", "pausa");
    await page.getByRole("button", { name: /Sí, en pausa/ }).click();
    await expect(aviso(page)).toContainText("en pausa");
  });

  test("invitar con celular abre WhatsApp directo a ese número", async ({ page }) => {
    await abrir(page, "usuarios");
    await page.fill("#i-correo", "nueva@pet.co");
    await page.fill("#i-telefono", "300 123 4567");
    await page.locator("#form-invitar button[type=submit]").click();
    const wa = page.locator(".envio-invitacion a.wa");
    await expect(wa).toContainText("3001234567");
    await expect(wa).toHaveAttribute("href", /wa\.me\/573001234567/);
    await expect(page.locator(".mensaje-invitacion")).toContainText("#invitado=nueva%40pet.co");
  });

  test("el enlace de la invitación abre Crear cuenta con el correo escrito", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinsesion" });
    await page.goto("/index.html?sinsesion&invitacion#invitado=nueva%40pet.co");
    await expect(page.locator("#cc-correo")).toHaveValue("nueva@pet.co");
  });

  test("enlace de correo reusado: mensaje que no habla solo de contraseña", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sinsesion" });
    await page.goto("/index.html?sinsesion&enlace#error=access_denied&error_code=otp_expired&error_description=x");
    await expect(page.locator("#error-login")).toContainText("Este enlace ya se usó");
  });

  test("Usuarios: el botón dice Cambiar sedes y deja marcar varias", async ({ page }) => {
    await abrir(page, "usuarios", { extra: "dossedes" });
    await page.getByRole("button", { name: "Cambiar sedes" }).first().click();
    await expect(page.locator('input[name="eu-sede"]')).toHaveCount(2);
  });
});


test.describe("Diseño La jornada (Hoy)", () => {
  test("saludo, cifras del día en tarjetas y citas en la jornada", async ({ page }) => {
    await abrir(page, "hoy");
    await expect(page.locator("#h-saludo")).toContainText(/Buen(os|as) (días|tardes|noches)/);
    await expect(page.locator("#h-cifras .cifra").first()).toContainText("Citas de hoy2");
    await expect(page.locator("#h-citas .jornada-cita")).toHaveCount(2);
  });

  test("cada mascota muestra su ícono de perro o gato", async ({ page }) => {
    await abrir(page, "hoy");
    await expect(page.locator('#h-citas .ico-especie[aria-label="perro"]').first()).toBeVisible();
    await expect(page.locator('#h-pendientes .ico-especie[aria-label="gato"]')).toHaveCount(1);
  });

  test("el menú tiene íconos y marca la sección actual", async ({ page }) => {
    await abrir(page, "hoy");
    await expect(page.locator('#menu-secciones a[aria-current="page"] svg')).toHaveCount(1);
    await expect(page.locator("#menu-secciones a svg").first()).toBeVisible();
  });

  test("Agenda: citas con ícono de especie y resumen en una frase", async ({ page }) => {
    await abrir(page, "agenda");
    await expect(page.locator('#lista-agenda .ico-especie[aria-label="perro"]').first()).toBeVisible();
    await expect(page.locator("#lista-agenda .resumen-agenda")).toContainText("2 citas");
    await expect(page.locator("#lista-agenda .resumen-agenda")).toContainText("Cobrado $35.000");
    await expect(page.locator("#lista-agenda .resumen-agenda")).toContainText("Por cobrar $40.000");
    await expect(page.locator("#agenda-titulo")).toContainText("Hoy, ");
  });

  test("Clientes: la tabla y la ficha muestran perro o gato", async ({ page }) => {
    await abrir(page, "clientes");
    await expect(page.locator('#c-lista .ico-especie[aria-label="gato"]')).toHaveCount(1);
    await page.locator("#c-lista button.enlace", { hasText: "Luna" }).click();
    await expect(page.locator('#c-ficha .ficha-cabeza .ico-especie[aria-label="perro"]')).toBeVisible();
    await expect(page.locator("#c-ficha .estado-cliente")).toHaveText("Cliente activo");
  });
});

test.describe("Restablecer contraseña", () => {
  test("enlace de recuperación: guardar la contraseña nueva", async ({ page }) => {
    await abrir(page, "hoy");
    await page.goto("/index.html?rec#access_token=abc&type=recovery");
    await page.fill("#nueva-clave", "nueva123"); await page.fill("#nueva-clave2", "nueva123");
    await page.locator("#form-clave button[type=submit]").click();
    await expect(aviso(page)).toContainText("contraseña quedó actualizada");
  });

  test("si la sesión del enlace se perdió: mensaje claro y pedir otro enlace", async ({ page }) => {
    await abrir(page, "hoy", { extra: "sesionperdida" });
    await page.goto("/index.html?sesionperdida&rec#access_token=abc&type=recovery");
    await page.fill("#nueva-clave", "nueva123"); await page.fill("#nueva-clave2", "nueva123");
    await page.locator("#form-clave button[type=submit]").click();
    await expect(page.locator("#error-clave")).toContainText("ya no está activo");
    await expect(page.locator("#error-clave")).not.toContainText("Auth session");
    await page.locator("#pedir-otro-enlace").click();
    await expect(page.locator("#form-olvide")).toBeVisible();
  });

  test("errores de Supabase en inglés salen en español y sin detalle técnico", async ({ page }) => {
    await abrir(page, "hoy");
    const r = await page.evaluate(() => [
      "Auth session missing!", "Error sending recovery email", "Token has expired or is invalid",
      "Password should contain at least one character of each: abc", "Algo raro que no conocemos",
    ].map((m) => mensajeError({ message: m })));
    for (const t of r) { expect(t).not.toMatch(/Detalle técnico|missing|sending|expired|should contain|raro/i); }
    expect(r[4]).toContain("avísale a DALU");
  });
});


test.describe("v19 · Diseño La jornada en todas las pantallas", () => {
  test("Agendar en celular: la ficha queda justo debajo de mascota y teléfono", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await abrir(page, "agendar");
    await page.locator("#a-mascota").fill("Luna");
    await page.locator("#a-telefono").fill("3001234567");
    await page.locator("#a-telefono").blur();
    await expect(page.locator("#a-ficha")).toContainText("Ya vino antes");
    const orden = await page.evaluate(() => document.querySelector("#a-sugerencias").nextElementSibling.id);
    expect(orden).toBe("a-ficha");
  });

  test("Agendar en computador: la ficha va a la derecha y habla en frases", async ({ page }) => {
    await abrir(page, "agendar");
    await page.locator("#a-mascota").fill("Luna");
    await page.locator("#a-telefono").fill("3001234567");
    await page.locator("#a-telefono").blur();
    await expect(page.locator(".hoja-agendar > #a-ficha")).toContainText("De Ana");
    await expect(page.locator("#a-ficha")).not.toContainText(" · ");
  });

  test("Catálogos: Agregar raza se abre en una ventana", async ({ page }) => {
    await abrir(page, "catalogos");
    await page.locator("#abrir-nueva-raza").click();
    await page.fill("#r-nombre", "Beagle");
    await page.fill("#r-bano", "42000");
    await page.locator("#nueva-raza button[type=submit]").click();
    await expect(aviso(page)).toContainText("Beagle quedó agregada");
  });

  test("Reportes: resumen en frase, sin recuadros de cifras", async ({ page }) => {
    await abrir(page, "reportes");
    await expect(page.locator(".resumen-frase").first()).toContainText("hiciste");
    await expect(page.locator("#rep-resultado .stat")).toHaveCount(0);
  });

  test("sin emojis en las pantallas principales", async ({ page }) => {
    for (const ruta of ["hoy", "agenda", "agendar", "reportes", "usuarios", "suscripcion"]) {
      await abrir(page, ruta);
      await page.waitForTimeout(300);
      const texto = await page.locator("#raiz").innerText();
      expect(texto, ruta).not.toMatch(/[📍👤🐾📅⚠✔✖⬇🔔⛔⏸]/u);
    }
  });
});

test("Hoy muestra las cifras del día: lo cobrado y lo que falta por cobrar", async ({ page }) => {
  await abrir(page, "hoy");
  await expect(page.locator("#h-cifras .cifra")).toHaveText(["Citas de hoy2", "Por atender1", "Cobrado$35.000", "Por cobrar$40.000"]);
});

