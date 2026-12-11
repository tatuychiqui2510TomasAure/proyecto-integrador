// API aislada para las pruebas de extremo a extremo (carpeta e2e) y la prueba de carga.
// Levanta un PostgreSQL embebido vacío en el puerto 5435, aplica las migraciones, carga la
// semilla y atiende la API en el puerto 4100. No toca la base de datos de demostración (5433).
// Uso: npm run e2e:servidor   (lo arranca Playwright automáticamente)
import EmbeddedPostgres from "embedded-postgres";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PUERTO_BD = 5435;
const PUERTO_API = Number(process.env.PUERTO_API ?? 4100);
const raiz = path.resolve(__dirname, "..");
const datos = path.join(raiz, ".pgdata-e2e");
const uploads = path.join(raiz, ".uploads-e2e");

async function main() {
  fs.rmSync(datos, { recursive: true, force: true });
  fs.rmSync(uploads, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: datos, user: "e2e", password: "e2e", port: PUERTO_BD, persistent: false, onLog: () => {} });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("practicas_e2e");

  Object.assign(process.env, {
    DATABASE_URL: `postgresql://e2e:e2e@localhost:${PUERTO_BD}/practicas_e2e?schema=public`,
    JWT_SECRET: "secreto-solo-para-pruebas-e2e-y-de-carga-local",
    PORT: String(PUERTO_API),
    FRONTEND_URL: "http://localhost:5180",
    UPLOADS_DIR: uploads,
    SMTP_HOST: "",
    // Sube el límite de intentos de ingreso: las pruebas inician sesión muchas veces.
    NODE_ENV: "test",
  });
  execSync("npx prisma migrate deploy", { cwd: raiz, env: process.env, stdio: "ignore" });
  execSync("npx tsx prisma/seed.ts", { cwd: raiz, env: process.env, stdio: "inherit" });
  // Para las capturas de los manuales: estudiantes en cada etapa del flujo (prisma/demo.ts).
  if (process.env.CON_DEMO) execSync("npx tsx prisma/demo.ts", { cwd: raiz, env: process.env, stdio: "inherit" });

  // Se importa después de fijar las variables, porque config.ts las lee al cargarse.
  const { crearApp } = await import("../src/app.js");
  const servidor = crearApp().listen(PUERTO_API, () => console.log(`API de pruebas e2e en http://localhost:${PUERTO_API}/api`));

  const detener = async () => {
    servidor.close();
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", detener);
  process.on("SIGTERM", detener);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
