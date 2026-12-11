import fs from "node:fs";
import path from "node:path";

export default async function () {
  await (globalThis as any).__PG__?.stop();
  fs.rmSync(path.resolve(__dirname, "../.pgdata-test-uploads"), { recursive: true, force: true });
}
