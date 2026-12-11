// Levanta un PostgreSQL local sin instalarlo (paquete embedded-postgres).
// Útil para desarrollo: npm run db:local en una terminal y npm run dev en otra.
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(__dirname, "../.pgdata");
const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "practicas",
  password: "practicas",
  port: 5433,
  persistent: true,
});

async function main() {
  const nueva = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (nueva) await pg.initialise();
  await pg.start();
  if (nueva) await pg.createDatabase("practicas");
  console.log("PostgreSQL local en postgresql://practicas:practicas@localhost:5433/practicas");
  console.log("Ctrl+C para detenerlo.");
  const detener = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", detener);
  process.on("SIGTERM", detener);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
