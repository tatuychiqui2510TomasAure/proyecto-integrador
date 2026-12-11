// Actividad 5 · Revisión de seguridad (docs/seguridad.md). Comprueba los controles frente a los
// riesgos del OWASP Top 10 que aplican a la plataforma: control de acceso, autenticación,
// manejo de archivos, configuración y fuga de información en errores.
import fs from "node:fs";
import path from "node:path";
import jwt from "jsonwebtoken";
import { nombreSeguro } from "../src/lib/archivos";
import { api, auth, crearCoordinador, crearEmpresa, crearEstudiante, crearOferta, crearPrograma, limpiarBD, PDF, prisma, token } from "./helpers";

afterAll(() => prisma.$disconnect());

describe("A01 Control de acceso: nadie consulta lo de otro (IDOR)", () => {
  let duena: { id: number; token: string };
  let otraEmpresa: { id: number; token: string };
  let estudiante: { id: number; token: string };
  let otroEstudiante: { id: number; token: string };
  let ids: { postulacion: number; practica: number; documento: number; convenio: number };

  beforeAll(async () => {
    await limpiarBD();
    await crearCoordinador();
    const programa = await crearPrograma();
    duena = await crearEmpresa();
    otraEmpresa = await crearEmpresa();
    estudiante = await crearEstudiante(programa.id);
    otroEstudiante = await crearEstudiante(programa.id);
    const oferta = await crearOferta(duena.id, programa.id);
    const p = await prisma.postulacion.create({ data: { estudianteId: estudiante.id, ofertaId: oferta.id, estado: "EN_EJECUCION", hojaVidaRuta: "ejemplos/cv.pdf" } });
    const practica = await prisma.practica.create({ data: { postulacionId: p.id, fechaInicio: new Date() } });
    const documento = await prisma.documento.create({ data: { practicaId: practica.id, tipo: "PLAN_TRABAJO", archivoRuta: "ejemplos/plan.pdf" } });
    const convenio = await prisma.convenio.findFirstOrThrow({ where: { empresaId: duena.id } });
    ids = { postulacion: p.id, practica: practica.id, documento: documento.id, convenio: convenio.id };
  });

  const rutasAjenas = () => [
    `/api/postulaciones/${ids.postulacion}`,
    `/api/postulaciones/${ids.postulacion}/hoja-vida`,
    `/api/practicas/${ids.practica}`,
    `/api/practicas/${ids.practica}/evaluaciones`,
    `/api/practicas/${ids.practica}/paz-y-salvo`,
    `/api/documentos/${ids.documento}/archivo`,
    `/api/estudiantes/${estudiante.id}/hoja-vida`,
  ];

  test("otro estudiante recibe 403 en cada recurso de la práctica ajena", async () => {
    for (const ruta of rutasAjenas()) {
      const r = await api().get(ruta).set(auth(otroEstudiante.token));
      expect([ruta, r.status]).toEqual([ruta, 403]);
    }
  });

  test("otra empresa recibe 403 en cada recurso de la práctica ajena y en el convenio ajeno", async () => {
    for (const ruta of [...rutasAjenas(), `/api/convenios/${ids.convenio}/soporte`, `/api/empresas/${duena.id}`]) {
      const r = await api().get(ruta).set(auth(otraEmpresa.token));
      expect([ruta, r.status]).toEqual([ruta, 403]);
    }
  });

  test("las listas solo traen lo propio aunque se pidan filtros de otros", async () => {
    const postulaciones = await api().get(`/api/postulaciones?ofertaId=1`).set(auth(otraEmpresa.token));
    expect(postulaciones.body).toEqual([]);
    const convenios = await api().get(`/api/convenios?empresaId=${duena.id}`).set(auth(otraEmpresa.token));
    expect(convenios.body.every((c: { empresa: { id: number } }) => c.empresa.id === otraEmpresa.id)).toBe(true);
    const ofertas = await api().get(`/api/ofertas?empresaId=${duena.id}`).set(auth(otraEmpresa.token));
    expect(ofertas.body).toEqual([]);
  });

  test("estudiante y empresa no entran a las rutas de coordinación", async () => {
    for (const t of [estudiante.token, duena.token]) {
      for (const ruta of ["/api/usuarios", "/api/reportes/resumen", "/api/reportes/exportar?formato=xlsx", "/api/empresas"]) {
        expect((await api().get(ruta).set(auth(t))).status).toBe(403);
      }
      expect((await api().patch(`/api/documentos/${ids.documento}`).set(auth(t)).send({ estado: "APROBADO" })).status).toBe(403);
      expect((await api().post("/api/programas").set(auth(t)).send({ nombre: "X", creditosMinimos: 1, promedioMinimo: 3 })).status).toBe(403);
    }
  });

  test("una cuenta de empresa sin empresa vinculada no ve datos de todas", async () => {
    await prisma.usuario.create({
      data: { correo: "huerfana@test.co", nombre: "Sin empresa", rol: "EMPRESA", contrasenaHash: (await prisma.usuario.findFirstOrThrow()).contrasenaHash },
    });
    const t = await token("huerfana@test.co").catch(() => null);
    // Puede o no iniciar sesión, pero ninguna consulta le devuelve datos.
    if (t) expect((await api().get("/api/postulaciones").set(auth(t))).status).toBe(403);
  });
});

describe("A07 Autenticación y sesión", () => {
  let estudiante: { id: number; token: string };
  beforeAll(async () => {
    await limpiarBD();
    estudiante = await crearEstudiante((await crearPrograma()).id);
  });

  test('un token sin firma ("alg: none") se rechaza', async () => {
    const sinFirma = jwt.sign({ rol: "COORDINADOR" }, "", { algorithm: "none", subject: String(estudiante.id) });
    expect((await api().get("/api/auth/yo").set(auth(sinFirma))).status).toBe(401);
  });

  test("cambiar el rol dentro del token no sirve: la firma deja de coincidir", async () => {
    const [cabecera, , firma] = estudiante.token.split(".");
    const carga = Buffer.from(JSON.stringify({ rol: "COORDINADOR", sub: String(estudiante.id) })).toString("base64url");
    expect((await api().get("/api/usuarios").set(auth(`${cabecera}.${carga}.${firma}`))).status).toBe(401);
  });

  test("el rol sale de la base de datos, no del token", async () => {
    // Aunque el token diga COORDINADOR (firmado con el secreto), el usuario es estudiante.
    const conRolFalso = jwt.sign({ rol: "COORDINADOR" }, process.env.JWT_SECRET!, { subject: String(estudiante.id), expiresIn: "5m" });
    expect((await api().get("/api/usuarios").set(auth(conRolFalso))).status).toBe(403);
  });

  test("la respuesta de ingreso nunca incluye el hash de la contraseña", async () => {
    const r = await api().post("/api/auth/login").send({ correo: (await prisma.usuario.findFirstOrThrow()).correo, contrasena: "Clave2026" });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toMatch(/contrasenaHash|\$2[aby]\$/);
  });
});

describe("A05 Configuración y A04 diseño: cabeceras, CORS y errores", () => {
  test("Helmet agrega las cabeceras de seguridad y oculta Express", async () => {
    const r = await api().get("/api/salud");
    expect(r.headers["x-powered-by"]).toBeUndefined();
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(r.headers["strict-transport-security"]).toBeDefined();
    expect(r.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  test("CORS solo autoriza al frontend configurado", async () => {
    const ajeno = await api().get("/api/salud").set("Origin", "https://sitio-malicioso.example");
    expect(ajeno.headers["access-control-allow-origin"]).not.toBe("https://sitio-malicioso.example");
    const propio = await api().get("/api/salud").set("Origin", "http://localhost:5173");
    expect(propio.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  test("los errores no muestran detalles internos", async () => {
    const malFormado = await api().post("/api/auth/login").set("Content-Type", "application/json").send('{"correo":');
    expect(malFormado.status).toBe(400);
    expect(JSON.stringify(malFormado.body)).not.toMatch(/at |node_modules|stack/i);
    const idRaro = await api().get("/api/ofertas/1%20OR%201=1").set(auth((await crearCoordinadorLocal()).token));
    expect(idRaro.status).toBe(400);
  });

  test("un cuerpo de más de 100 KB se rechaza", async () => {
    const r = await api().post("/api/auth/login").send({ correo: "a@b.co", contrasena: "x".repeat(150_000) });
    expect(r.status).toBe(413);
  });
});

async function crearCoordinadorLocal() {
  const correo = `coord${Date.now()}@test.co`;
  return { token: await crearCoordinador(correo) };
}

describe("A03 Inyección y A08 integridad de archivos", () => {
  let estudiante: { id: number; token: string };
  beforeAll(async () => {
    await limpiarBD();
    estudiante = await crearEstudiante((await crearPrograma()).id);
  });

  test("un texto con SQL en la búsqueda se trata como texto, no como consulta", async () => {
    const r = await api().get(`/api/ofertas?q=${encodeURIComponent("' OR 1=1; DROP TABLE \"Usuario\"; --")}`).set(auth(estudiante.token));
    expect(r.status).toBe(200);
    expect(r.body).toEqual([]);
    expect(await prisma.usuario.count()).toBeGreaterThan(0);
  });

  test("un ejecutable renombrado a .pdf se rechaza por su contenido", async () => {
    const r = await api()
      .put("/api/estudiantes/yo/hoja-vida")
      .set(auth(estudiante.token))
      .attach("archivo", Buffer.from("MZ\x90\x00 programa de Windows"), { filename: "cv.pdf", contentType: "application/pdf" });
    expect(r.status).toBe(400);
  });

  test("el nombre original del archivo no se usa en el disco", async () => {
    const r = await api()
      .put("/api/estudiantes/yo/hoja-vida")
      .set(auth(estudiante.token))
      .attach("archivo", PDF, { filename: "../../../server.ts.pdf", contentType: "application/pdf" });
    expect(r.status).toBe(200);
    const e = await prisma.estudiante.findUniqueOrThrow({ where: { usuarioId: estudiante.id } });
    expect(e.hojaVidaRuta).toMatch(/^hojas-vida\/[0-9a-f-]{36}\.pdf$/);
    expect(fs.existsSync(path.resolve(process.env.UPLOADS_DIR!, e.hojaVidaRuta!))).toBe(true);
  });

  test("los nombres de descarga no pueden romper la cabecera Content-Disposition", () => {
    expect(nombreSeguro('convenio-"CONV\r\n2026"-Peña')).toBe("convenio-CONV-2026-Pena");
    expect(nombreSeguro("../../etc/passwd")).toBe("..-..-etc-passwd");
    expect(nombreSeguro("¿?")).toBe("archivo");
  });
});
