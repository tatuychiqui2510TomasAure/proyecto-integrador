// HU-01 y HU-03: ingreso, cierre de sesión y control de acceso por rol en el navegador.
import { expect, test } from "@playwright/test";
import { CUENTAS, ingresar, salir } from "./utilidades";

test("una contraseña incorrecta muestra un error y no deja entrar", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(CUENTAS.estudiante);
  await page.getByLabel("Contraseña").fill("ClaveEquivocada1");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL(/\/ingresar/);
});

test("sin sesión, las páginas internas llevan al ingreso", async ({ page }) => {
  await page.goto("/coordinacion/usuarios");
  await expect(page).toHaveURL(/\/ingresar/);
});

const roles = [
  { rol: "coordinación", correo: CUENTAS.coordinacion, inicio: /\/coordinacion\/postulaciones/, menu: ["Indicadores", "Empresas", "Convenios", "Usuarios"] },
  { rol: "estudiante", correo: CUENTAS.estudiante, inicio: /\/estudiante\/ofertas/, menu: ["Ofertas", "Mis postulaciones", "Mi perfil"] },
  { rol: "empresa", correo: CUENTAS.empresa, inicio: /\/empresa\/ofertas/, menu: ["Mis ofertas", "Postulantes", "Mi empresa"] },
];

for (const r of roles) {
  test(`${r.rol}: entra a su panel, ve solo su menú y cierra sesión`, async ({ page }) => {
    await ingresar(page, r.correo);
    await expect(page).toHaveURL(r.inicio);
    const menu = page.getByRole("navigation");
    for (const opcion of r.menu) await expect(menu.getByRole("link", { name: opcion, exact: true })).toBeVisible();
    await salir(page);
  });
}

test("un estudiante no puede abrir las páginas de coordinación ni de empresa", async ({ page }) => {
  await ingresar(page, CUENTAS.estudiante);
  await page.goto("/coordinacion/usuarios");
  await expect(page).toHaveURL(/\/estudiante\/ofertas/);
  await page.goto("/empresa/postulantes");
  await expect(page).toHaveURL(/\/estudiante\/ofertas/);
  await expect(page.getByRole("link", { name: "Usuarios" })).toHaveCount(0);
});
