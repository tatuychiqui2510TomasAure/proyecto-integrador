// Prueba de carga de RNF-02: "el 95 % de las peticiones responde en menos de 2 segundos con
// 100 usuarios simultáneos". Uso: npm run carga   (o probar-carga.bat en la raíz)
//
// 1. Arranca la API aislada de las pruebas e2e (puerto 4100, PostgreSQL embebido propio en el
//    5435) en otro proceso, para que el generador de carga no le quite CPU al servidor.
// 2. Crea 100 cuentas (80 estudiantes, 12 usuarios de empresa y 8 de coordinación), 25 ofertas
//    y 160 postulaciones previas, para que las consultas no corran sobre tablas vacías.
// 3. Los 100 usuarios ingresan escalonados en 10 s y durante 60 s repiten lo que hace su rol en
//    la plataforma, con una pausa de 0,5 a 1,5 s entre acciones (un usuario real tarda mucho más).
// 4. Mide cada petición y escribe el resultado en docs/resultados/.
//
// Variables opcionales: USUARIOS (100), DURACION_S (60), PAUSA_MS (1000), SUBIDA_S (10).
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const API = "http://localhost:4100/api";
const USUARIOS = Number(process.env.USUARIOS ?? 100);
const DURACION_S = Number(process.env.DURACION_S ?? 60);
const PAUSA_MS = Number(process.env.PAUSA_MS ?? 1000);
const SUBIDA_S = Number(process.env.SUBIDA_S ?? 10);
const LIMITE_MS = 2000;
const CONTRASENA = "Carga2026";
const raiz = path.resolve(__dirname, "..");

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const azar = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

// ---------------------------------------------------------------- servidor

function arrancarServidor() {
  const hijo = spawn(process.execPath, ["--import", "tsx", "scripts/servidor-e2e.ts"], { cwd: raiz, stdio: ["ignore", "ignore", "inherit"] });
  const detener = () => {
    // En Windows hay que cerrar el árbol completo (Node y el PostgreSQL embebido).
    try {
      if (process.platform === "win32") execSync(`taskkill /pid ${hijo.pid} /T /F`, { stdio: "ignore" });
      else hijo.kill("SIGTERM");
    } catch {
      /* ya terminó */
    }
  };
  return { hijo, detener };
}

async function esperarSalud() {
  for (let i = 0; i < 180; i++) {
    try {
      if ((await fetch(`${API}/salud`)).ok) return;
    } catch {
      /* aún arrancando */
    }
    await esperar(1000);
  }
  throw new Error("La API de pruebas no respondió en 3 minutos");
}

// ---------------------------------------------------------------- datos

type Rol = "ESTUDIANTE" | "EMPRESA" | "COORDINADOR";
interface Cuenta {
  correo: string;
  rol: Rol;
}

async function prepararDatos(): Promise<Cuenta[]> {
  const prisma = new PrismaClient({ datasourceUrl: "postgresql://e2e:e2e@localhost:5435/practicas_e2e?schema=public" });
  const hash = await bcrypt.hash(CONTRASENA, 10); // mismo costo que las cuentas reales
  const sistemas = await prisma.programa.findFirstOrThrow({ where: { nombre: "Ingeniería de Sistemas" } });
  const empresa = await prisma.empresa.findFirstOrThrow({ where: { estado: "APROBADA" } });

  const nEstudiantes = Math.round(USUARIOS * 0.8);
  const nEmpresa = Math.round(USUARIOS * 0.12);
  const nCoordinacion = USUARIOS - nEstudiantes - nEmpresa;
  const cuentas: Cuenta[] = [];

  const ofertas: { id: number }[] = [];
  for (let i = 1; i <= 25; i++) {
    ofertas.push(
      await prisma.oferta.create({
        data: {
          empresaId: empresa.id,
          titulo: `Oferta de carga ${i}`,
          descripcion: "Oferta creada para la prueba de carga con una descripción de longitud normal.",
          perfil: "Estudiante de últimos semestres.",
          modalidad: azar(["PRESENCIAL", "REMOTA", "HIBRIDA"] as const),
          ciudad: "Cúcuta",
          cupos: 50,
          fechaLimite: new Date(Date.now() + 30 * 86_400_000),
          programas: { connect: [{ id: sistemas.id }] },
        },
      }),
    );
  }

  for (let i = 1; i <= nEstudiantes; i++) {
    const correo = `carga.est${i}@unipamplona.edu.co`;
    const u = await prisma.usuario.create({
      data: {
        correo,
        nombre: `Estudiante de carga ${i}`,
        rol: "ESTUDIANTE",
        contrasenaHash: hash,
        estudiante: {
          create: { codigo: `C${String(i).padStart(9, "0")}`, programaId: sistemas.id, semestre: 9, creditos: 140, promedio: 4.0, telefono: "3000000000", hojaVidaRuta: "ejemplos/hoja-vida-ejemplo.pdf" },
        },
      },
    });
    // Dos postulaciones previas por estudiante, en las primeras ofertas.
    await prisma.postulacion.createMany({
      data: [0, 1].map((k) => ({ estudianteId: u.id, ofertaId: ofertas[(i + k) % 10].id, hojaVidaRuta: "ejemplos/hoja-vida-ejemplo.pdf" })),
    });
    cuentas.push({ correo, rol: "ESTUDIANTE" });
  }
  for (let i = 1; i <= nEmpresa; i++) {
    const correo = `carga.emp${i}@solucionesandinas.co`;
    await prisma.usuario.create({
      data: { correo, nombre: `Usuario de empresa ${i}`, rol: "EMPRESA", contrasenaHash: hash, aceptaPolitica: new Date(), usuarioEmpresa: { create: { empresaId: empresa.id, cargo: "Tutor" } } },
    });
    cuentas.push({ correo, rol: "EMPRESA" });
  }
  for (let i = 1; i <= nCoordinacion; i++) {
    const correo = `carga.coord${i}@unipamplona.edu.co`;
    await prisma.usuario.create({ data: { correo, nombre: `Coordinación ${i}`, rol: "COORDINADOR", contrasenaHash: hash, coordinador: { create: {} } } });
    cuentas.push({ correo, rol: "COORDINADOR" });
  }
  await prisma.$disconnect();
  // Ofertas 11 a 25: ahí se postulan los estudiantes durante la prueba (no tienen postulación previa).
  ofertasLibres = ofertas.slice(10).map((o) => o.id);
  return cuentas;
}
let ofertasLibres: number[] = [];

// ---------------------------------------------------------------- medición

const medidas = new Map<string, { ms: number[]; errores: number }>();
const fallos = new Map<string, number>();

async function peticion(etiqueta: string, metodo: string, ruta: string, token?: string, cuerpo?: unknown, segundoPlano = false) {
  const cabeceras: Record<string, string> = {};
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  if (segundoPlano) cabeceras["X-Segundo-Plano"] = "1";
  let body: BodyInit | undefined;
  if (cuerpo instanceof FormData) body = cuerpo;
  else if (cuerpo !== undefined) {
    cabeceras["Content-Type"] = "application/json";
    body = JSON.stringify(cuerpo);
  }
  const m = medidas.get(etiqueta) ?? { ms: [], errores: 0 };
  medidas.set(etiqueta, m);
  const t0 = performance.now();
  try {
    const r = await fetch(`${API}${ruta}`, { method: metodo, headers: cabeceras, body });
    const datos = await r.arrayBuffer();
    m.ms.push(performance.now() - t0);
    if (!r.ok) {
      m.errores++;
      const clave = `${etiqueta} → ${r.status} ${Buffer.from(datos).toString().slice(0, 120)}`;
      fallos.set(clave, (fallos.get(clave) ?? 0) + 1);
      return null;
    }
    return { r, datos };
  } catch (e) {
    m.ms.push(performance.now() - t0);
    m.errores++;
    const clave = `${etiqueta} → ${(e as Error).message}`;
    fallos.set(clave, (fallos.get(clave) ?? 0) + 1);
    return null;
  }
}

// Lo que hace cada rol en la plataforma, con su frecuencia relativa (las páginas que más se abren).
type Accion = [peso: number, (token: string) => Promise<unknown>];
const ACCIONES: Record<Rol, Accion[]> = {
  ESTUDIANTE: [
    [4, (t) => peticion("GET /ofertas", "GET", "/ofertas", t)],
    [1, (t) => peticion("GET /ofertas (filtro)", "GET", "/ofertas?modalidad=REMOTA&q=carga", t)],
    [3, (t) => peticion("GET /postulaciones", "GET", "/postulaciones", t)],
    [2, (t) => peticion("GET /notificaciones", "GET", "/notificaciones", t, undefined, true)],
    [1, (t) => peticion("GET /estudiantes/yo", "GET", "/estudiantes/yo", t)],
    [1, (t) => peticion("GET /auth/yo", "GET", "/auth/yo", t)],
  ],
  EMPRESA: [
    [3, (t) => peticion("GET /ofertas", "GET", "/ofertas", t)],
    [4, (t) => peticion("GET /postulaciones", "GET", "/postulaciones", t)],
    [2, (t) => peticion("GET /notificaciones", "GET", "/notificaciones", t, undefined, true)],
    [1, (t) => peticion("GET /convenios", "GET", "/convenios", t)],
  ],
  COORDINADOR: [
    [3, (t) => peticion("GET /postulaciones?estado", "GET", "/postulaciones?estado=POSTULADO", t)],
    [2, (t) => peticion("GET /postulaciones", "GET", "/postulaciones", t)],
    [2, (t) => peticion("GET /reportes/resumen", "GET", "/reportes/resumen", t)],
    [1, (t) => peticion("GET /reportes/filtros", "GET", "/reportes/filtros", t)],
    [1, (t) => peticion("GET /empresas", "GET", "/empresas", t)],
    [1, (t) => peticion("GET /convenios", "GET", "/convenios", t)],
    [1, (t) => peticion("GET /usuarios", "GET", "/usuarios", t)],
  ],
};

function elegir(acciones: Accion[]) {
  const total = acciones.reduce((s, [p]) => s + p, 0);
  let x = Math.random() * total;
  for (const [p, f] of acciones) if ((x -= p) < 0) return f;
  return acciones[0][1];
}

async function usuarioVirtual(c: Cuenta, retraso: number, fin: number) {
  await esperar(retraso);
  const login = await peticion("POST /auth/login", "POST", "/auth/login", undefined, { correo: c.correo, contrasena: CONTRASENA });
  if (!login) return;
  let token = JSON.parse(Buffer.from(login.datos).toString()).token as string;

  if (c.rol === "ESTUDIANTE") {
    // Una escritura real: postularse a una oferta (multipart, como lo envía el navegador).
    const f = new FormData();
    await peticion("POST /ofertas/:id/postulaciones", "POST", `/ofertas/${azar(ofertasLibres)}/postulaciones`, token, f);
  }
  while (Date.now() < fin) {
    const r = (await elegir(ACCIONES[c.rol])(token)) as { r: Response } | null;
    const renovado = r?.r.headers.get("X-Token-Renovado");
    if (renovado) token = renovado; // igual que el frontend (sesión deslizante, RNF-01)
    await esperar(PAUSA_MS * (0.5 + Math.random()));
  }
}

// ---------------------------------------------------------------- informe

function percentil(ordenados: number[], p: number) {
  if (!ordenados.length) return 0;
  return ordenados[Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)];
}
const ms = (n: number) => `${Math.round(n)} ms`;

function informe(inicio: Date, segundos: number) {
  const filas: string[] = [];
  const todas: number[] = [];
  let errores = 0;
  for (const [etiqueta, m] of [...medidas].sort((a, b) => b[1].ms.length - a[1].ms.length)) {
    const o = [...m.ms].sort((a, b) => a - b);
    todas.push(...o);
    errores += m.errores;
    filas.push(`| ${etiqueta} | ${o.length} | ${m.errores} | ${ms(percentil(o, 50))} | ${ms(percentil(o, 95))} | ${ms(percentil(o, 99))} | ${ms(o.at(-1) ?? 0)} |`);
  }
  todas.sort((a, b) => a - b);
  const p95 = percentil(todas, 95);
  const bajoLimite = todas.filter((x) => x < LIMITE_MS).length / todas.length;
  const pctErrores = errores / todas.length;
  const cumple = p95 < LIMITE_MS && pctErrores < 0.01;

  return {
    cumple,
    texto: `# Prueba de carga RNF-02

- Fecha: ${inicio.toLocaleString("es-CO", { timeZone: "America/Bogota" })}
- Usuarios simultáneos: ${USUARIOS} (${Math.round(USUARIOS * 0.8)} estudiantes, ${Math.round(USUARIOS * 0.12)} de empresa, ${USUARIOS - Math.round(USUARIOS * 0.8) - Math.round(USUARIOS * 0.12)} de coordinación)
- Duración: ${SUBIDA_S} s de ingreso escalonado y ${DURACION_S} s de uso; pausa media entre acciones de ${PAUSA_MS} ms
- Equipo: ${process.env.COMPUTERNAME ?? "equipo local"}, Node ${process.version}, API y base de datos en el mismo equipo

## Resultado

**${cumple ? "CUMPLE" : "NO CUMPLE"}** RNF-02: el percentil 95 es ${ms(p95)} (límite ${ms(LIMITE_MS)}).

- Peticiones: ${todas.length} (${(todas.length / segundos).toFixed(1)} por segundo)
- Respondidas en menos de 2 s: ${(bajoLimite * 100).toFixed(2)} %
- Errores: ${errores} (${(pctErrores * 100).toFixed(2)} %)
- Mediana: ${ms(percentil(todas, 50))} · p95: ${ms(p95)} · p99: ${ms(percentil(todas, 99))} · máximo: ${ms(todas.at(-1) ?? 0)}

## Por petición

| Petición | Cantidad | Errores | Mediana | p95 | p99 | Máximo |
|---|---:|---:|---:|---:|---:|---:|
${filas.join("\n")}
${fallos.size ? `\n## Errores\n\n${[...fallos].map(([k, n]) => `- ${n} × ${k}`).join("\n")}\n` : ""}`,
  };
}

// ---------------------------------------------------------------- principal

async function main() {
  console.log("Arrancando la API de pruebas (base de datos propia, no toca la demostración)…");
  const servidor = arrancarServidor();
  try {
    await esperarSalud();
    console.log(`Creando ${USUARIOS} cuentas y datos de prueba…`);
    const cuentas = await prepararDatos();

    console.log(`Simulando ${USUARIOS} usuarios simultáneos durante ${SUBIDA_S + DURACION_S} s…`);
    const inicio = new Date();
    const t0 = Date.now();
    const fin = t0 + (SUBIDA_S + DURACION_S) * 1000;
    const reloj = setInterval(() => process.stdout.write(`  ${Math.round((Date.now() - t0) / 1000)} s · ${[...medidas.values()].reduce((s, m) => s + m.ms.length, 0)} peticiones\r`), 2000);
    await Promise.all(cuentas.map((c, i) => usuarioVirtual(c, (i / cuentas.length) * SUBIDA_S * 1000, fin)));
    clearInterval(reloj);

    const { cumple, texto } = informe(inicio, (Date.now() - t0) / 1000);
    const carpeta = path.resolve(raiz, "../docs/resultados");
    fs.mkdirSync(carpeta, { recursive: true });
    const archivo = path.join(carpeta, `carga-${inicio.toISOString().slice(0, 16).replace(/[:T]/g, "-")}.md`);
    fs.writeFileSync(archivo, texto);
    console.log(`\n${texto}\nInforme guardado en ${archivo}`);
    process.exitCode = cumple ? 0 : 1;
  } finally {
    servidor.detener();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
