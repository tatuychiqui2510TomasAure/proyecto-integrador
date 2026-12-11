// Genera las imágenes de los manuales de usuario (docs/manuales/img) con los datos de
// demostración. Se ejecuta con: npx playwright test -c playwright.capturas.config.ts
import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { CUENTAS, ingresar } from "../pruebas/utilidades";

const CARPETA = path.resolve(__dirname, "../../docs/manuales/img");

/** Guarda la pantalla completa o solo el elemento indicado (por ejemplo, un diálogo). */
async function foto(page: Page, nombre: string, elemento?: Locator) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000); // las listas se llenan después de cargar la página
  await page.mouse.move(0, 0);
  const archivo = path.join(CARPETA, `${nombre}.png`);
  if (elemento) await elemento.screenshot({ path: archivo });
  else await page.screenshot({ path: archivo });
}

const menu = (page: Page, opcion: string) => page.getByRole("navigation").getByRole("link", { name: opcion, exact: true }).click();

test("páginas públicas", async ({ page }) => {
  await page.goto("/ingresar");
  await foto(page, "01-ingreso");
  await page.getByRole("link", { name: "¿Olvidó su contraseña?" }).click();
  await foto(page, "02-recuperar");
  await page.goto("/registro-empresa");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await foto(page, "03-registro-empresa");
});

test("estudiante", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  await foto(page, "10-est-ofertas");
  await page.locator("article").filter({ hasText: "Practicante de soporte de TI" }).getByRole("button", { name: "Postularme" }).click();
  await foto(page, "11-est-postularse", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await menu(page, "Mi perfil");
  await foto(page, "12-est-perfil");

  await ingresar(page, "estudiante3@unipamplona.edu.co"); // Valentina, en ejecución
  await menu(page, "Mis postulaciones");
  await page.setViewportSize({ width: 1280, height: 900 });
  await foto(page, "13-est-seguimiento");
  await page.getByRole("button", { name: /Avisos/ }).click();
  await foto(page, "14-est-avisos");
  await page.keyboard.press("Escape");

  await ingresar(page, "estudiante6@unipamplona.edu.co"); // Daniel, finalizada
  await menu(page, "Mis postulaciones");
  await page.getByRole("button", { name: "Ver historial" }).first().click();
  await page.setViewportSize({ width: 1280, height: 1300 });
  await foto(page, "15-est-finalizada");
});

test("verificación pública del paz y salvo", async ({ page }) => {
  await ingresar(page, "estudiante6@unipamplona.edu.co");
  const codigo = await page.evaluate(async () => {
    const r = await fetch("/api/postulaciones", { headers: { Authorization: `Bearer ${localStorage.getItem("practicas.token")}` } });
    const lista = await r.json();
    return lista.find((p: { practica?: { pazYSalvoCodigo?: string } }) => p.practica?.pazYSalvoCodigo).practica.pazYSalvoCodigo as string;
  });
  await page.getByRole("button", { name: "Salir" }).click();
  await page.goto(`/verificar/${codigo}`);
  await expect(page.getByText("Documento auténtico")).toBeVisible();
  await foto(page, "16-verificar-paz-y-salvo");
});

test("empresa", async ({ page }) => {
  await ingresar(page, CUENTAS.empresa);
  await foto(page, "20-emp-ofertas");
  await page.getByRole("button", { name: "Publicar oferta" }).click();
  await page.setViewportSize({ width: 1280, height: 1000 });
  await foto(page, "21-emp-publicar", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await menu(page, "Postulantes");
  await foto(page, "22-emp-postulantes");
  await page.locator("li").filter({ hasText: "Mariana Peña" }).getByRole("button", { name: "Preseleccionar" }).click();
  await foto(page, "23-emp-preseleccionar", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await menu(page, "Mi empresa");
  await foto(page, "24-emp-mi-empresa");

  await ingresar(page, "empresa3@energiadeloriente.co"); // evalúa a Sofía
  await menu(page, "Postulantes");
  await page.locator("li").filter({ hasText: "Sofía Villamizar" }).getByRole("button", { name: "Detalle" }).click();
  await page.setViewportSize({ width: 1280, height: 1400 });
  await foto(page, "25-emp-rubrica", page.getByRole("dialog"));
});

test("coordinación", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  await foto(page, "30-coord-postulaciones");
  await page.locator("select").first().selectOption("");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await foto(page, "31-coord-todas");
  await page.locator("li").filter({ hasText: "Valentina Ortiz" }).getByRole("button", { name: "Detalle" }).click();
  await foto(page, "32-coord-detalle", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await page.locator("select").first().selectOption("EN_EVALUACION");
  await page.locator("li").filter({ hasText: "Sofía Villamizar" }).getByRole("button", { name: "Detalle" }).click();
  await page.setViewportSize({ width: 1280, height: 1400 });
  await foto(page, "33-coord-evaluacion", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });

  await menu(page, "Empresas");
  await foto(page, "34-coord-empresas");
  await menu(page, "Convenios");
  await foto(page, "35-coord-convenios");
  await page.getByRole("button", { name: "Registrar convenio" }).click();
  await foto(page, "36-coord-registrar-convenio", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await menu(page, "Ofertas");
  await foto(page, "37-coord-ofertas");
  await menu(page, "Usuarios");
  await foto(page, "38-coord-usuarios");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  await foto(page, "39-coord-nuevo-usuario", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await page.getByRole("row").filter({ hasText: "Andrés Pabón" }).getByRole("button", { name: "Editar" }).click();
  await foto(page, "39b-coord-editar-usuario", page.getByRole("dialog"));
  await page.keyboard.press("Escape");
  await menu(page, "Indicadores");
  await expect(page.getByText("Ind-01", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 1500 });
  await foto(page, "40-coord-indicadores");
});
