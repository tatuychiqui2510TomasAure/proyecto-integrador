// HU-03: coordinación corrige los datos académicos de un estudiante y desactiva una cuenta.
import { expect, test } from "@playwright/test";
import { CONTRASENA, CUENTAS, ingresar } from "./utilidades";

test.describe.configure({ mode: "serial" });

const ANDRES = "Andrés Pabón Duarte";

test("coordinación corrige los créditos y el promedio de un estudiante", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  await page.getByRole("navigation").getByRole("link", { name: "Usuarios" }).click();
  await page.getByPlaceholder("Buscar por nombre, correo o código").fill("Pabón");
  const fila = page.getByRole("row").filter({ hasText: ANDRES });
  await expect(fila).toContainText("98 créditos");

  await fila.getByRole("button", { name: "Editar" }).click();
  const dialogo = page.getByRole("dialog", { name: `Editar a ${ANDRES}` });
  await expect(dialogo.getByLabel("Créditos aprobados")).toHaveValue("98");
  await dialogo.getByLabel("Créditos aprobados").fill("125");
  await dialogo.getByLabel("Promedio acumulado").fill("3.8");
  await dialogo.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialogo).toBeHidden();
  await expect(fila).toContainText("125 créditos · prom. 3.80");
});

test("el estudiante ve sus datos corregidos y ya cumple los requisitos", async ({ page }) => {
  await ingresar(page, CUENTAS.estudianteSinRequisitos);
  await page.getByRole("navigation").getByRole("link", { name: "Mi perfil" }).click();
  await expect(page.getByText("125 (mínimo 120)")).toBeVisible();
  await expect(page.getByText("3.80 (mínimo 3.30)")).toBeVisible();
});

test("una cuenta desactivada no puede ingresar", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  await page.getByRole("navigation").getByRole("link", { name: "Usuarios" }).click();
  await page.getByPlaceholder("Buscar por nombre, correo o código").fill("Pabón");
  const fila = page.getByRole("row").filter({ hasText: ANDRES });
  await fila.getByRole("button", { name: "Desactivar" }).click();
  await expect(fila).toContainText("Inactivo");
  await page.getByRole("button", { name: "Salir" }).click();

  await page.getByLabel("Correo").fill(CUENTAS.estudianteSinRequisitos);
  await page.getByLabel("Contraseña").fill(CONTRASENA);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("alert")).toContainText("desactivada");
});
