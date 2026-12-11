// HU-05 a HU-09: una empresa nueva se registra, coordinación la aprueba y le registra el
// convenio, la empresa publica una oferta y un estudiante la encuentra.
import { expect, test } from "@playwright/test";
import { CUENTAS, enDias, ingresar, pdf, salir } from "./utilidades";

test.describe.configure({ mode: "serial" });

const EMPRESA = {
  nit: "900777888-5",
  razonSocial: "Tecnologías del Catatumbo S.A.S.",
  representante: "Natalia Ramírez",
  correo: "talento@tecnocatatumbo.co",
  contrasena: "Catatumbo2026",
};
const OFERTA = "Practicante de analítica de datos";

test("la empresa envía la solicitud de registro", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByRole("link", { name: "Registrar empresa" }).click();
  await page.getByLabel("NIT").fill(EMPRESA.nit);
  await page.getByLabel("Razón social").fill(EMPRESA.razonSocial);
  await page.getByLabel("Teléfono").fill("6075550000");
  await page.getByLabel("Dirección").fill("Avenida 0 # 12-30, Cúcuta");
  await page.getByLabel("Nombre completo").fill(EMPRESA.representante);
  await page.getByLabel("Cargo").fill("Coordinadora de talento humano");
  await page.getByLabel("Correo").fill(EMPRESA.correo);
  await page.getByLabel("Contraseña").fill(EMPRESA.contrasena);

  const enviar = page.getByRole("button", { name: "Enviar solicitud" });
  await expect(enviar).toBeDisabled(); // sin aceptar la política de datos no se puede enviar
  await page.getByRole("checkbox").check();
  await enviar.click();
  await expect(page.getByRole("heading", { name: "Solicitud enviada" })).toBeVisible();
});

test("mientras está pendiente, la empresa no puede publicar ofertas", async ({ page }) => {
  await ingresar(page, EMPRESA.correo, EMPRESA.contrasena);
  await expect(page.getByText(/Su empresa está pendiente/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Publicar oferta" })).toBeDisabled();
});

test("coordinación aprueba la empresa y registra su convenio", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  await page.getByRole("navigation").getByRole("link", { name: "Empresas" }).click();
  const tarjeta = page.locator("article").filter({ hasText: EMPRESA.razonSocial });
  await tarjeta.getByRole("button", { name: "Aprobar" }).click();
  await expect(tarjeta).toHaveCount(0); // sale de la lista de pendientes

  await page.getByRole("navigation").getByRole("link", { name: "Convenios" }).click();
  await page.getByRole("button", { name: "Registrar convenio" }).click();
  const dialogo = page.getByRole("dialog", { name: "Registrar convenio" });
  await dialogo.getByLabel("Empresa (solo aprobadas)").selectOption({ label: `${EMPRESA.razonSocial} · NIT ${EMPRESA.nit}` });
  await dialogo.getByLabel("Número del convenio").fill("CONV-2026-090");
  await dialogo.getByLabel("Fecha de inicio").fill(enDias(-1));
  await dialogo.getByLabel("Fecha de fin").fill(enDias(365));
  await dialogo.locator('input[name="soporte"]').setInputFiles(pdf("convenio.pdf"));
  await dialogo.getByRole("button", { name: "Guardar" }).click();
  await expect(dialogo).toBeHidden();
  const fila = page.getByRole("row").filter({ hasText: "CONV-2026-090" });
  await expect(fila).toContainText(EMPRESA.razonSocial);
  await expect(fila).toContainText("Vigente");
});

test("la empresa aprobada publica una oferta", async ({ page }) => {
  await ingresar(page, EMPRESA.correo, EMPRESA.contrasena);
  await page.getByRole("button", { name: "Publicar oferta" }).click();
  const dialogo = page.getByRole("dialog", { name: "Publicar oferta" });
  await dialogo.getByLabel("Título").fill(OFERTA);
  await dialogo.getByLabel("Descripción de las actividades").fill("Construcción de tableros de indicadores y limpieza de datos de producción.");
  await dialogo.getByLabel("Perfil requerido").fill("Estudiante con bases de SQL y estadística.");
  await dialogo.getByLabel("Modalidad").selectOption("REMOTA");
  await dialogo.getByLabel("Ciudad").fill("Cúcuta");
  await dialogo.getByLabel("Cupos").fill("2");
  await dialogo.getByLabel("Fecha límite para postularse").fill(enDias(30));
  await dialogo.getByLabel("Ingeniería de Sistemas").check();
  await dialogo.getByRole("button", { name: "Publicar" }).click();
  await expect(dialogo).toBeHidden();
  await expect(page.locator("article").filter({ hasText: OFERTA })).toContainText("Abierta");
  await salir(page);
});

test("el estudiante encuentra la oferta nueva con el buscador", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  await page.getByPlaceholder("Buscar por cargo o empresa").fill("analítica");
  const tarjeta = page.locator("article").filter({ hasText: OFERTA });
  await expect(tarjeta).toContainText(EMPRESA.razonSocial);
  await expect(tarjeta).toContainText("Remota");
  await expect(page.locator("article")).toHaveCount(1);
});
