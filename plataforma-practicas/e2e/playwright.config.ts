import { defineConfig } from "@playwright/test";

// Pruebas de extremo a extremo: abren la plataforma en Microsoft Edge (viene con Windows,
// así no hay que descargar navegadores) y recorren el flujo de los tres roles.
// Playwright arranca por su cuenta una API aislada (puerto 4100, base de datos propia que se
// crea vacía y se carga con la semilla) y el frontend en el puerto 5180. Los datos de
// demostración de la sustentación no se tocan.
export default defineConfig({
  testDir: "./pruebas",
  // El flujo de la práctica avanza por etapas que dependen unas de otras: se ejecuta en orden.
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:5180",
    channel: process.env.NAVEGADOR ?? "msedge",
    locale: "es-CO",
    timezoneId: "America/Bogota",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "npm run e2e:servidor",
      cwd: "../backend",
      url: "http://localhost:4100/api/salud",
      timeout: 180_000,
      reuseExistingServer: false,
      stdout: "ignore",
      env: { NODE_NO_WARNINGS: "1" },
      stderr: "pipe",
    },
    {
      command: "npm run dev -- --port 5180 --strictPort",
      cwd: "../frontend",
      url: "http://localhost:5180",
      timeout: 60_000,
      reuseExistingServer: false,
      env: { API_URL: "http://localhost:4100", NODE_NO_WARNINGS: "1" },
    },
  ],
});
