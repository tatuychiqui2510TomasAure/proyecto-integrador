// Actividad 2 · HU-04, HU-05, HU-06, HU-07: perfil del estudiante, registro y validación
// de empresas y registro de convenios con aviso de vencimiento.
import { avisarConveniosPorVencer } from "../src/modulos/convenios/convenios.servicio";
import { api, auth, bandejaPruebas, CONTRASENA, crearCoordinador, crearEstudiante, crearPrograma, enDias, limpiarBD, PDF, prisma } from "./helpers";

let coord: string;
beforeAll(async () => {
  await limpiarBD();
  coord = await crearCoordinador();
});
afterAll(() => prisma.$disconnect());

const solicitud = (nit: string, correo: string) => ({
  empresa: { nit, razonSocial: "Tecnologías del Oriente S.A.S.", sector: "PRIVADO", direccion: "Av. 0 # 12-45, Cúcuta", telefono: "6075712345" },
  representante: { nombre: "Marta Ruiz", correo, cargo: "Gerente", contrasena: CONTRASENA },
  aceptaPolitica: true,
});

describe("HU-05 Solicitud de registro de empresa", () => {
  test("queda PENDIENTE y avisa a coordinación", async () => {
    const r = await api().post("/api/empresas").send(solicitud("900111222-3", "marta@oriente.co"));
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe("PENDIENTE");
    expect(bandejaPruebas.some((c) => c.para === "coord@test.co" && c.asunto.includes("Nueva solicitud"))).toBe(true);
  });

  test("sin aceptar la política de datos no se registra (RNF-06)", async () => {
    const r = await api().post("/api/empresas").send({ ...solicitud("900111333-4", "otro@oriente.co"), aceptaPolitica: false });
    expect(r.status).toBe(400);
  });

  test("no se repite el NIT", async () => {
    const r = await api().post("/api/empresas").send(solicitud("900111222-3", "nuevo@oriente.co"));
    expect(r.status).toBe(409);
  });

  test("el representante puede iniciar sesión y ve su empresa pendiente", async () => {
    const login = await api().post("/api/auth/login").send({ correo: "marta@oriente.co", contrasena: CONTRASENA });
    expect(login.status).toBe(200);
    expect(login.body.usuario.empresa.estado).toBe("PENDIENTE");
  });
});

describe("HU-06 Aprobación o rechazo de empresas", () => {
  test("el rechazo exige causa", async () => {
    const e = await prisma.empresa.findUniqueOrThrow({ where: { nit: "900111222-3" } });
    const r = await api().patch(`/api/empresas/${e.id}/estado`).set(auth(coord)).send({ estado: "RECHAZADA" });
    expect(r.status).toBe(400);
  });

  test("al aprobar, la empresa recibe un correo y queda en la bitácora", async () => {
    const e = await prisma.empresa.findUniqueOrThrow({ where: { nit: "900111222-3" } });
    const r = await api().patch(`/api/empresas/${e.id}/estado`).set(auth(coord)).send({ estado: "APROBADA" });
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe("APROBADA");
    expect(bandejaPruebas.some((c) => c.para === "marta@oriente.co" && c.asunto.includes("aprobado"))).toBe(true);
    expect(await prisma.bitacora.count({ where: { accion: "APRUEBA_EMPRESA", entidadId: e.id } })).toBe(1);
  });

  test("al rechazar con causa, la causa llega en el correo", async () => {
    await api().post("/api/empresas").send(solicitud("800999000-1", "rechazo@test.co"));
    const e = await prisma.empresa.findUniqueOrThrow({ where: { nit: "800999000-1" } });
    const r = await api().patch(`/api/empresas/${e.id}/estado`).set(auth(coord)).send({ estado: "RECHAZADA", causa: "NIT no coincide con el RUT" });
    expect(r.status).toBe(200);
    expect(bandejaPruebas.find((c) => c.para === "rechazo@test.co" && c.asunto.includes("rechazado"))?.texto).toContain("NIT no coincide");
  });
});

describe("HU-07 Convenios", () => {
  let empresaId: number;
  beforeAll(async () => {
    empresaId = (await prisma.empresa.findUniqueOrThrow({ where: { nit: "900111222-3" } })).id;
  });

  test("se registra con fechas y soporte PDF", async () => {
    const r = await api()
      .post("/api/convenios")
      .set(auth(coord))
      .field("empresaId", empresaId)
      .field("numero", "CONV-2026-001")
      .field("fechaInicio", "2026-01-15")
      .field("fechaFin", "2027-01-14")
      .attach("soporte", PDF, { filename: "convenio.pdf", contentType: "application/pdf" });
    expect(r.status).toBe(201);
    expect(r.body).not.toHaveProperty("soporteRuta");
    const soporte = await api().get(`/api/convenios/${r.body.id}/soporte`).set(auth(coord));
    expect(soporte.status).toBe(200);
    expect(soporte.headers["content-type"]).toBe("application/pdf");
  });

  test("sin soporte, con fechas al revés o con empresa no aprobada se rechaza", async () => {
    const sinSoporte = await api().post("/api/convenios").set(auth(coord)).field("empresaId", empresaId).field("numero", "X-1").field("fechaInicio", "2026-01-01").field("fechaFin", "2027-01-01");
    expect(sinSoporte.status).toBe(400);
    const alReves = await api()
      .post("/api/convenios")
      .set(auth(coord))
      .field("empresaId", empresaId)
      .field("numero", "X-2")
      .field("fechaInicio", "2027-01-01")
      .field("fechaFin", "2026-01-01")
      .attach("soporte", PDF, { filename: "c.pdf", contentType: "application/pdf" });
    expect(alReves.status).toBe(400);
    const rechazada = await prisma.empresa.findUniqueOrThrow({ where: { nit: "800999000-1" } });
    const noAprobada = await api()
      .post("/api/convenios")
      .set(auth(coord))
      .field("empresaId", rechazada.id)
      .field("numero", "X-3")
      .field("fechaInicio", "2026-01-01")
      .field("fechaFin", "2027-01-01")
      .attach("soporte", PDF, { filename: "c.pdf", contentType: "application/pdf" });
    expect(noAprobada.status).toBe(400);
  });

  test("RNF-07: solo PDF reales de hasta 5 MB", async () => {
    const base = () => api().post("/api/convenios").set(auth(coord)).field("empresaId", empresaId).field("numero", "X-4").field("fechaInicio", "2026-01-01").field("fechaFin", "2027-01-01");
    const word = await base().attach("soporte", Buffer.from("hola"), { filename: "c.docx", contentType: "application/msword" });
    expect(word.status).toBe(400);
    const disfrazado = await base().attach("soporte", Buffer.from("no soy un pdf"), { filename: "c.pdf", contentType: "application/pdf" });
    expect(disfrazado.status).toBe(400);
    const grande = Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]);
    const muyGrande = await base().attach("soporte", grande, { filename: "c.pdf", contentType: "application/pdf" });
    expect(muyGrande.status).toBe(400);
    expect(muyGrande.body.error).toContain("5 MB");
  });

  test("avisa una sola vez cuando faltan 30 días o menos", async () => {
    const c = await prisma.convenio.create({
      data: { empresaId, numero: "CONV-POR-VENCER", fechaInicio: enDias(-300), fechaFin: enDias(20), soporteRuta: "x.pdf" },
    });
    await prisma.convenio.create({ data: { empresaId, numero: "CONV-LEJANO", fechaInicio: enDias(-10), fechaFin: enDias(200), soporteRuta: "x.pdf" } });
    expect(await avisarConveniosPorVencer()).toBe(1);
    expect(bandejaPruebas.some((m) => m.asunto.includes("CONV-POR-VENCER") && m.para === "coord@test.co")).toBe(true);
    expect(bandejaPruebas.some((m) => m.asunto.includes("CONV-POR-VENCER") && m.para === "marta@oriente.co")).toBe(true);
    expect(await avisarConveniosPorVencer()).toBe(0);

    const lista = await api().get("/api/convenios?vigencia=POR_VENCER").set(auth(coord));
    expect(lista.body.map((x: { id: number }) => x.id)).toContain(c.id);
  });

  test("al renovar un convenio se reinicia el aviso", async () => {
    const c = await prisma.convenio.findUniqueOrThrow({ where: { numero: "CONV-POR-VENCER" } });
    const r = await api().patch(`/api/convenios/${c.id}`).set(auth(coord)).field("fechaFin", enDias(400).toISOString().slice(0, 10));
    expect(r.status).toBe(200);
    expect(r.body.vigencia).toBe("VIGENTE");
    expect(r.body.avisoEnviado).toBeNull();
  });

  test("la empresa solo ve sus propios convenios", async () => {
    const t = (await api().post("/api/auth/login").send({ correo: "marta@oriente.co", contrasena: CONTRASENA })).body.token;
    const r = await api().get("/api/convenios").set(auth(t));
    expect(r.status).toBe(200);
    expect(r.body.every((c: { empresaId: number }) => c.empresaId === empresaId)).toBe(true);
  });
});

describe("HU-04 Perfil del estudiante", () => {
  let est: { id: number; token: string };
  beforeAll(async () => {
    est = await crearEstudiante((await crearPrograma("Ingeniería Civil")).id, { completo: false });
  });

  test("el perfil empieza incompleto y se completa con semestre, teléfono y hoja de vida", async () => {
    expect((await api().get("/api/estudiantes/yo").set(auth(est.token))).body.perfilCompleto).toBe(false);
    await api().patch("/api/estudiantes/yo").set(auth(est.token)).send({ semestre: 8, telefono: "3109876543" });
    const r = await api().put("/api/estudiantes/yo/hoja-vida").set(auth(est.token)).attach("archivo", PDF, { filename: "cv.pdf", contentType: "application/pdf" });
    expect(r.status).toBe(200);
    expect(r.body.perfilCompleto).toBe(true);
  });

  test("el estudiante no puede cambiar sus propios créditos ni promedio", async () => {
    await api().patch("/api/estudiantes/yo").set(auth(est.token)).send({ creditos: 999, promedio: 5 });
    const e = await prisma.estudiante.findUniqueOrThrow({ where: { usuarioId: est.id } });
    expect(e.creditos).toBe(140);
  });
});
