import { expect, type Page } from "@playwright/test";

/** Contraseña de las cuentas que crea la semilla (backend/prisma/seed.ts). */
export const CONTRASENA = "Practicas2026";

export const CUENTAS = {
  coordinacion: "coordinacion@unipamplona.edu.co",
  estudiante: "estudiante@unipamplona.edu.co", // Laura Gómez Rincón, cumple requisitos
  estudianteSinRequisitos: "estudiante2@unipamplona.edu.co", // Andrés Pabón, perfil incompleto
  empresa: "empresa@solucionesandinas.co", // Soluciones Andinas, aprobada y con convenio
  empresaPendiente: "empresa2@agronorte.co",
};

/** PDF mínimo válido para las cargas de archivos. */
export const pdf = (nombre: string) => ({
  name: nombre,
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
});

/** Fecha local en formato AAAA-MM-DD, desplazada los días indicados. */
export function enDias(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString("en-CA");
}

/** Ingresa por el formulario y espera a llegar a la página de inicio del rol. */
export async function ingresar(page: Page, correo: string, contrasena = CONTRASENA) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(correo);
  await page.getByLabel("Contraseña").fill(contrasena);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/ingresar/);
}

export async function salir(page: Page) {
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/ingresar/);
}

/** Llama a la API con la sesión que el navegador guardó (para leer datos que la vista no muestra). */
export function apiConSesion<T>(page: Page, ruta: string): Promise<T> {
  return page.evaluate(async (r) => {
    const res = await fetch(`/api${r}`, { headers: { Authorization: `Bearer ${localStorage.getItem("practicas.token")}` } });
    return res.json();
  }, ruta);
}
