// HU-10 a HU-16: recorrido completo de una práctica entre los tres roles, desde la postulación
// hasta el paz y salvo. Cada prueba deja la postulación en la etapa que necesita la siguiente.
import { expect, test, type Page } from "@playwright/test";
import { apiConSesion, CUENTAS, ingresar, pdf } from "./utilidades";

test.describe.configure({ mode: "serial" });

const OFERTA = "Practicante de desarrollo web";
const ESTUDIANTE = "Laura Gómez Rincón";

/** Fila del estudiante en Postulaciones (coordinación) o Postulantes (empresa). */
const fila = (page: Page) => page.locator("li").filter({ hasText: ESTUDIANTE }).filter({ hasText: OFERTA });

/** Coordinación: filtra por estado y abre el detalle de la postulación. */
async function abrirDetalle(page: Page, estado?: string) {
  if (estado) await page.locator("select").first().selectOption(estado);
  await fila(page).getByRole("button", { name: "Detalle" }).click();
  return page.getByRole("dialog", { name: "Detalle de la postulación" });
}

/** Tarjeta de la postulación en "Mis postulaciones" del estudiante. */
const tarjetaEstudiante = (page: Page) => page.locator("section").filter({ hasText: OFERTA });

/** Diligencia una rúbrica con la misma nota en todos los criterios y la envía. */
async function evaluar(page: Page, criterios: string[], nota: string) {
  for (const c of criterios) await page.getByLabel(c, { exact: true }).fill(nota);
  page.once("dialog", (d) => d.accept()); // "La evaluación no se puede modificar..."
  await page.getByRole("button", { name: "Enviar evaluación" }).click();
}

test("un estudiante con el perfil incompleto no puede postularse", async ({ page }) => {
  await ingresar(page, CUENTAS.estudianteSinRequisitos);
  await expect(page.getByText("Para postularse debe completar su perfil")).toBeVisible();
  await page.locator("article").filter({ hasText: OFERTA }).getByRole("button", { name: "Postularme" }).click();
  await page.getByRole("button", { name: "Confirmar postulación" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Complete su perfil");
});

test("1. el estudiante se postula a la oferta", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  const tarjeta = page.locator("article").filter({ hasText: OFERTA });
  await tarjeta.getByRole("button", { name: "Postularme" }).click();
  await page.getByRole("button", { name: "Confirmar postulación" }).click();
  await expect(page.getByText("Postulación enviada")).toBeVisible();
  await page.getByRole("link", { name: "Ver mis postulaciones" }).click();
  await expect(tarjetaEstudiante(page)).toContainText("Postulado");
  // La fecha se muestra en la hora de Colombia (antes, de noche salía el día siguiente).
  const hoy = new Date().toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Bogota" });
  await expect(tarjetaEstudiante(page)).toContainText(`Postulado el ${hoy}`);
});

test("2. coordinación verifica los requisitos", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  await expect(fila(page)).toContainText("créditos"); // se ve el chequeo de créditos y promedio
  await fila(page).getByRole("button", { name: "Requisitos verificados" }).click();
  await expect(fila(page)).toHaveCount(0); // sale del filtro "Postulado"
});

test("3. la empresa preselecciona con fecha de entrevista y acepta", async ({ page }) => {
  await ingresar(page, CUENTAS.empresa);
  await page.getByRole("navigation").getByRole("link", { name: "Postulantes" }).click();
  await fila(page).getByRole("button", { name: "Preseleccionar" }).click();
  const dialogo = page.getByRole("dialog", { name: "Preseleccionar candidato" });
  await dialogo.getByLabel(/Fecha y hora de la entrevista/).fill("2026-12-10T09:30");
  await dialogo.getByRole("button", { name: "Preseleccionar" }).click();
  await expect(fila(page)).toContainText("Preseleccionado");
  await expect(fila(page)).toContainText("Entrevista:");

  await fila(page).getByRole("button", { name: "Aceptar" }).click();
  await expect(fila(page)).toContainText("Aceptado");
});

test("4. el estudiante ve el cambio de estado y carga el plan de trabajo", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  // Cada cambio de estado deja un aviso en la campana (HU-15).
  await expect(page.getByRole("button", { name: /Avisos: \d+ sin leer/ })).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Mis postulaciones" }).click();
  const tarjeta = tarjetaEstudiante(page);
  await expect(tarjeta).toContainText("Aceptado");
  await tarjeta.getByLabel("Archivo PDF").setInputFiles(pdf("plan-de-trabajo.pdf"));
  await tarjeta.getByRole("button", { name: "Enviar plan de trabajo" }).click();
  await expect(tarjeta.getByRole("button", { name: "Plan de trabajo" })).toBeVisible();
  await expect(tarjeta).toContainText("en revisión");
});

test("5. coordinación aprueba el plan y autoriza el inicio", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  const dialogo = await abrirDetalle(page, "ACEPTADO");
  await dialogo.getByRole("button", { name: "Aprobar" }).click();
  await expect(dialogo.getByText("Aprobó el plan de trabajo")).toBeVisible();
  await dialogo.getByRole("button", { name: "Autorizar inicio" }).click();
  await expect(dialogo.getByRole("list", { name: "Estado: En ejecución" })).toBeVisible();
});

test("6. el estudiante carga el informe final", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  await page.getByRole("navigation").getByRole("link", { name: "Mis postulaciones" }).click();
  const tarjeta = tarjetaEstudiante(page);
  await expect(tarjeta).toContainText("En ejecución");
  await tarjeta.getByLabel("Tipo de documento").selectOption("INFORME_FINAL");
  await tarjeta.getByLabel("Archivo PDF").setInputFiles(pdf("informe-final.pdf"));
  await tarjeta.getByRole("button", { name: "Enviar informe final" }).click();
  await expect(tarjeta.getByRole("button", { name: "Informe final" })).toBeVisible();
});

test("7. coordinación aprueba el informe final y pasa la práctica a evaluación", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  const dialogo = await abrirDetalle(page, "EN_EJECUCION");
  await dialogo.getByRole("button", { name: "Aprobar" }).click();
  await expect(dialogo.getByText("Aprobó el informe final")).toBeVisible();
  await dialogo.getByRole("button", { name: "Pasar a evaluación" }).click();
  await expect(dialogo.getByRole("list", { name: "Estado: En evaluación" })).toBeVisible();
  await expect(dialogo).toContainText("Rúbrica de desempeño del practicante (Tutor de la empresa): pendiente");
});

test("8. el tutor de la empresa diligencia la rúbrica de desempeño", async ({ page }) => {
  await ingresar(page, CUENTAS.empresa);
  await page.getByRole("navigation").getByRole("link", { name: "Postulantes" }).click();
  const dialogo = await abrirDetalle(page);
  await expect(dialogo).toContainText("Rúbrica de desempeño del practicante");
  await evaluar(
    page,
    ["Conocimientos técnicos", "Calidad del trabajo", "Responsabilidad y cumplimiento", "Trabajo en equipo y comunicación", "Iniciativa y aprendizaje"],
    "4.5",
  );
  await expect(dialogo.getByText("4,50")).toBeVisible();
  await expect(dialogo.getByRole("button", { name: "Enviar evaluación" })).toHaveCount(0);
});

test("9. coordinación evalúa y finaliza la práctica con la nota ponderada", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  const dialogo = await abrirDetalle(page, "EN_EVALUACION");
  await evaluar(page, ["Plan de trabajo", "Informes de avance", "Informe final", "Aporte a la formación"], "4.1");
  // RN-08: 50 % empresa (4,5) y 50 % coordinación (4,1) = 4,30.
  await expect(dialogo).toContainText("la nota final será 4,30");
  await dialogo.getByRole("button", { name: "Finalizar" }).click();
  await expect(dialogo).toContainText("Nota final 4,30 · Aprobada");
});

test("10. el estudiante ve su nota, descarga el paz y salvo y este se puede verificar", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  await page.getByRole("navigation").getByRole("link", { name: "Mis postulaciones" }).click();
  const tarjeta = tarjetaEstudiante(page);
  await expect(tarjeta).toContainText("Finalizada");
  await expect(tarjeta).toContainText("Nota final 4,30 · Aprobada");

  const pestana = page.waitForEvent("popup");
  await tarjeta.getByRole("button", { name: "Descargar paz y salvo" }).click();
  await (await pestana).close();

  // El código de verificación va impreso en el PDF; aquí se lee por la API.
  const postulaciones = await apiConSesion<{ oferta: { titulo: string }; practica: { pazYSalvoCodigo: string } }[]>(page, "/postulaciones");
  const codigo = postulaciones.find((p) => p.oferta.titulo === OFERTA)!.practica.pazYSalvoCodigo;
  await page.goto(`/verificar/${codigo}`);
  await expect(page.getByText("Documento auténtico")).toBeVisible();
  await expect(page.getByText(ESTUDIANTE)).toBeVisible();

  await page.goto("/verificar/codigo-que-no-existe");
  await expect(page.getByRole("alert")).toContainText("No existe un paz y salvo con ese código");
});

test("11. el historial muestra quién hizo cada cambio", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  await page.getByRole("navigation").getByRole("link", { name: "Mis postulaciones" }).click();
  const tarjeta = tarjetaEstudiante(page);
  await tarjeta.getByRole("button", { name: "Ver historial" }).click();
  for (const paso of ["Postulado → En revisión", "Preseleccionado → Aceptado", "Aprobó el plan de trabajo", "En evaluación → Finalizada"]) {
    await expect(tarjeta.getByText(paso)).toBeVisible();
  }
  await expect(tarjeta.getByText("Carlos Mendoza").first()).toBeVisible(); // usuario de la empresa
});
