// HU-17 y HU-18: panel de indicadores y exportación (después del flujo de 03-practica).
import { expect, test } from "@playwright/test";
import { CUENTAS, ingresar } from "./utilidades";

test("coordinación consulta los indicadores y los exporta a Excel y PDF", async ({ page }) => {
  await ingresar(page, CUENTAS.coordinacion);
  await page.getByRole("navigation").getByRole("link", { name: "Indicadores" }).click();
  for (const ind of ["Ind-01", "Ind-02", "Ind-03", "Ind-04"]) await expect(page.getByText(ind, { exact: true })).toBeVisible();

  for (const [boton, extension] of [["Exportar a Excel", ".xlsx"], ["Exportar a PDF", ".pdf"]]) {
    const descarga = page.waitForEvent("download");
    await page.getByRole("button", { name: boton }).click();
    expect((await descarga).suggestedFilename()).toMatch(new RegExp(`\\${extension}$`));
  }
});

test("la empresa y el estudiante no ven el panel de indicadores", async ({ page }) => {
  for (const correo of [CUENTAS.empresa, CUENTAS.estudiante]) {
    await ingresar(page, correo);
    await page.goto("/coordinacion/indicadores");
    await expect(page.getByText("Ind-01", { exact: true })).toHaveCount(0);
    await expect(page).not.toHaveURL(/indicadores/);
  }
});
