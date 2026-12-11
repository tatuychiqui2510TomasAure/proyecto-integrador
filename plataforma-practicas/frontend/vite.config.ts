import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// El frontend no instala los tipos de Node; basta con declarar lo que se usa aquí.
declare const process: { env: Record<string, string | undefined> };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // En desarrollo las peticiones a /api van al backend Express. Las pruebas de extremo a
    // extremo usan otra API (con su propia base de datos) y la indican en API_URL.
    proxy: { "/api": process.env.API_URL ?? "http://localhost:4000" },
  },
});
