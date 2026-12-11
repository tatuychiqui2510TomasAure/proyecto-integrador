// RNF-01 y RNF-02: bcrypt en hilos de trabajo.
// bcryptjs está escrito en JavaScript: cada comparación con costo 10 ocupa unos 130 ms de CPU.
// En el hilo principal, cuando muchos usuarios ingresan a la vez, eso frena todas las demás
// peticiones (la prueba de carga midió ingresos de 4 a 7 s). Aquí se reparte entre varios
// hilos para usar los núcleos del equipo y dejar libre el hilo que atiende la API.
import os from "node:os";
import { Worker } from "node:worker_threads";

const CODIGO_HILO = `
const { parentPort, workerData } = require("node:worker_threads");
const bcrypt = require(workerData.ruta);
parentPort.on("message", ({ id, op, a, b }) => {
  try {
    const r = op === "hash" ? bcrypt.hashSync(a, b) : bcrypt.compareSync(a, b);
    parentPort.postMessage({ id, r });
  } catch (e) {
    parentPort.postMessage({ id, error: String(e) });
  }
});`;

interface Hilo {
  worker: Worker;
  pendientes: number;
}
type Respuesta = { id: number; r?: string | boolean; error?: string };

const TAMANO = Math.max(1, Math.min(4, os.availableParallelism() - 1));
const esperando = new Map<number, { resolver: (v: never) => void; rechazar: (e: Error) => void; hilo: Hilo }>();
const hilos: Hilo[] = [];
let siguienteId = 0;
let temporizador: NodeJS.Timeout | undefined;

/** Cierra los hilos tras un segundo sin trabajo; se vuelven a crear con la siguiente petición. */
function cerrarSiInactivos() {
  clearTimeout(temporizador);
  if (esperando.size > 0) return;
  temporizador = setTimeout(() => {
    if (esperando.size > 0) return;
    for (const h of hilos.splice(0)) void h.worker.terminate();
  }, 1000);
  temporizador.unref();
}

function crearHilo(): Hilo {
  const hilo: Hilo = { worker: new Worker(CODIGO_HILO, { eval: true, workerData: { ruta: require.resolve("bcryptjs") } }), pendientes: 0 };
  hilo.worker.unref(); // no impide que el proceso termine (pruebas, scripts)
  hilo.worker.on("message", ({ id, r, error }: Respuesta) => {
    const t = esperando.get(id);
    if (!t) return;
    esperando.delete(id);
    hilo.pendientes--;
    if (error) t.rechazar(new Error(error));
    else t.resolver(r as never);
    cerrarSiInactivos();
  });
  hilo.worker.on("error", (e: Error) => {
    // Si un hilo falla, se rechazan sus tareas y se reemplaza.
    for (const [id, t] of esperando) if (t.hilo === hilo) (esperando.delete(id), t.rechazar(e));
    const i = hilos.indexOf(hilo);
    if (i >= 0) hilos[i] = crearHilo();
  });
  return hilo;
}

function ejecutar<T>(op: "hash" | "compare", a: string, b: string | number): Promise<T> {
  clearTimeout(temporizador);
  if (hilos.length === 0) for (let i = 0; i < TAMANO; i++) hilos.push(crearHilo());
  const hilo = hilos.reduce((min, h) => (h.pendientes < min.pendientes ? h : min));
  const id = siguienteId++;
  hilo.pendientes++;
  return new Promise<T>((resolver, rechazar) => {
    esperando.set(id, { resolver: resolver as (v: never) => void, rechazar, hilo });
    hilo.worker.postMessage({ id, op, a, b });
  });
}

export const hashBcrypt = (contrasena: string, costo: number) => ejecutar<string>("hash", contrasena, costo);
export const compararBcrypt = (contrasena: string, hash: string) => ejecutar<boolean>("compare", contrasena, hash);
