// Levanta un PostgreSQL embebido y vacío solo para las pruebas y aplica las migraciones.
import EmbeddedPostgres from "embedded-postgres";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PUERTO = 5434;

export default async function () {
  const dir = path.resolve(__dirname, "../.pgdata-test");
  fs.rmSync(dir, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: "pruebas", password: "pruebas", port: PUERTO, persistent: false, onLog: () => {}, onError: () => {} });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("practicas_test");
  (globalThis as any).__PG__ = pg;

  process.env.DATABASE_URL = `postgresql://pruebas:pruebas@localhost:${PUERTO}/practicas_test?schema=public`;
  process.env.JWT_SECRET = "secreto-de-pruebas-automaticas-con-mas-de-32-caracteres";
  process.env.UPLOADS_DIR = path.resolve(__dirname, "../.pgdata-test-uploads");
  process.env.SMTP_HOST = "";
  execSync("npx prisma migrate deploy", { cwd: path.resolve(__dirname, ".."), env: process.env, stdio: "ignore" });
}
