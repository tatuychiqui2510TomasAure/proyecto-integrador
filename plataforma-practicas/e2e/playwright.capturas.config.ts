import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Capturas de pantalla para los manuales de usuario (docs/manuales/img). No son pruebas:
// recorren las pantallas con los datos de demostración y guardan una imagen de cada una.
// Uso: npx playwright test -c playwright.capturas.config.ts
export default defineConfig({
  ...base,
  testDir: "./capturas",
  reporter: "list",
  use: { ...base.use, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  webServer: (Array.isArray(base.webServer) ? base.webServer : []).map((s, i) =>
    i === 0 ? { ...s, env: { ...s.env, CON_DEMO: "1" } } : s,
  ),
});
