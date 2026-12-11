// Actividad 4 · HU-14: plan de trabajo, informes de avance e informe final.
import { motivoNoPermiteCarga } from "../src/modulos/practicas/practicas.rutas";
import { api, auth, bandejaPruebas, crearCoordinador, crearEmpresa, crearEstudiante, crearOferta, crearPrograma, limpiarBD, PDF, prisma } from "./helpers";

afterAll(() => prisma.$disconnect());

/** Crea una postulación ya avanzada hasta `estado`, con su práctica (y plan aprobado si ya inició). */
async function practicaEn(estado: "ACEPTADO" | "EN_EJECUCION", empresaId: number, programaId: number, estudianteId: number) {
  const oferta = await crearOferta(empresaId, programaId);
  const p = await prisma.postulacion.create({
    data: { estudianteId, ofertaId: oferta.id, estado, hojaVidaRuta: "ejemplos/cv.pdf", historial: { create: { nuevo: estado, usuarioId: estudianteId } } },
  });
  const practica = await prisma.practica.create({
    data: {
      postulacionId: p.id,
      fechaInicio: estado === "EN_EJECUCION" ? new Date() : null,
      documentos: estado === "EN_EJECUCION" ? { create: { tipo: "PLAN_TRABAJO", estado: "APROBADO", archivoRuta: "ejemplos/plan.pdf" } } : undefined,
    },
  });
  return { postulacionId: p.id, practicaId: practica.id };
}

describe("HU-14 Reglas de carga (unitaria)", () => {
  test("el plan solo con la postulación Aceptada y los informes solo En ejecución", () => {
    expect(motivoNoPermiteCarga("PLAN_TRABAJO", "ACEPTADO", [])).toBeNull();
    expect(motivoNoPermiteCarga("PLAN_TRABAJO", "EN_EJECUCION", [])).not.toBeNull();
    expect(motivoNoPermiteCarga("INFORME_AVANCE", "ACEPTADO", [])).toContain("En ejecución");
    expect(motivoNoPermiteCarga("INFORME_FINAL", "EN_EVALUACION", [])).toContain("En ejecución");
    expect(motivoNoPermiteCarga("INFORME_AVANCE", "EN_EJECUCION", [])).toBeNull();
  });

  test("un informe de avance a la vez y nada después del informe final", () => {
    const avanceEnRevision = [{ tipo: "INFORME_AVANCE", estado: "EN_REVISION" }];
    expect(motivoNoPermiteCarga("INFORME_AVANCE", "EN_EJECUCION", avanceEnRevision)).toContain("Espere");
    expect(motivoNoPermiteCarga("INFORME_FINAL", "EN_EJECUCION", avanceEnRevision)).toContain("Espere");
    expect(motivoNoPermiteCarga("INFORME_AVANCE", "EN_EJECUCION", [{ tipo: "INFORME_AVANCE", estado: "APROBADO" }])).toBeNull();
    expect(motivoNoPermiteCarga("INFORME_AVANCE", "EN_EJECUCION", [{ tipo: "INFORME_AVANCE", estado: "DEVUELTO" }])).toBeNull();
    expect(motivoNoPermiteCarga("INFORME_AVANCE", "EN_EJECUCION", [{ tipo: "INFORME_FINAL", estado: "EN_REVISION" }])).toContain("informe final");
    expect(motivoNoPermiteCarga("INFORME_FINAL", "EN_EJECUCION", [{ tipo: "INFORME_FINAL", estado: "DEVUELTO" }])).toBeNull();
  });
});

describe("HU-14 Informes de avance e informe final", () => {
  let coord: string;
  let empresa: { id: number; token: string };
  let est: { id: number; token: string };
  let practica: { postulacionId: number; practicaId: number };

  const subir = (tipo: string, t = est.token, practicaId = practica.practicaId) =>
    api()
      .post(`/api/practicas/${practicaId}/documentos`)
      .set(auth(t))
      .field("tipo", tipo)
      .attach("archivo", PDF, { filename: "informe.pdf", contentType: "application/pdf" });
  const revisar = (id: number, estado: string, observaciones?: string, t = coord) =>
    api().patch(`/api/documentos/${id}`).set(auth(t)).send({ estado, observaciones });
  const aEvaluacion = () => api().patch(`/api/postulaciones/${practica.postulacionId}/estado`).set(auth(coord)).send({ estado: "EN_EVALUACION" });

  beforeAll(async () => {
    await limpiarBD();
    coord = await crearCoordinador();
    const programaId = (await crearPrograma()).id;
    empresa = await crearEmpresa();
    est = await crearEstudiante(programaId, { correo: "andres@test.co" });
    practica = await practicaEn("EN_EJECUCION", empresa.id, programaId, est.id);
  });

  test("con la práctica solo Aceptada no se cargan informes", async () => {
    const otro = await crearEstudiante((await crearPrograma("Ingeniería Industrial")).id);
    const aceptada = await practicaEn("ACEPTADO", empresa.id, (await prisma.programa.findFirstOrThrow()).id, otro.id);
    const r = await subir("INFORME_AVANCE", otro.token, aceptada.practicaId);
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("En ejecución");
  });

  test("solo se aceptan los tres tipos de documento y en PDF", async () => {
    expect((await subir("ACTA")).status).toBe(400);
    const txt = await api()
      .post(`/api/practicas/${practica.practicaId}/documentos`)
      .set(auth(est.token))
      .field("tipo", "INFORME_AVANCE")
      .attach("archivo", Buffer.from("hola"), { filename: "informe.txt", contentType: "text/plain" });
    expect(txt.status).toBe(400);
  });

  test("la empresa no carga documentos y el estudiante no los revisa", async () => {
    expect((await subir("INFORME_AVANCE", empresa.token)).status).toBe(403);
  });

  test("el informe de avance queda En revisión y se avisa a coordinación", async () => {
    bandejaPruebas.length = 0;
    const r = await subir("INFORME_AVANCE");
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe("EN_REVISION");
    expect(bandejaPruebas.some((c) => c.para === "coord@test.co" && c.asunto === "Informe de avance para revisar")).toBe(true);
    expect((await revisar(r.body.id, "APROBADO", undefined, est.token)).status).toBe(403);
  });

  test("mientras un informe está en revisión no se carga otro", async () => {
    const r = await subir("INFORME_AVANCE");
    expect(r.status).toBe(409);
    expect((await subir("INFORME_FINAL")).status).toBe(409);
  });

  test("coordinación lo devuelve con observaciones y el estudiante ve el motivo", async () => {
    const doc = await prisma.documento.findFirstOrThrow({ where: { practicaId: practica.practicaId, tipo: "INFORME_AVANCE" } });
    expect((await revisar(doc.id, "DEVUELTO")).status).toBe(400); // sin observaciones
    bandejaPruebas.length = 0;
    expect((await revisar(doc.id, "DEVUELTO", "Faltan las horas de la semana 3")).status).toBe(200);
    expect(bandejaPruebas.some((c) => c.para === "andres@test.co" && c.asunto === "Su informe de avance fue devuelto" && c.texto.includes("semana 3"))).toBe(true);
    expect((await revisar(doc.id, "APROBADO")).status).toBe(409); // ya fue revisado

    const p = await api().get(`/api/postulaciones/${practica.postulacionId}`).set(auth(est.token));
    const devuelto = p.body.practica.documentos.find((d: { id: number }) => d.id === doc.id);
    expect(devuelto).toMatchObject({ estado: "DEVUELTO", observaciones: "Faltan las horas de la semana 3" });
  });

  test("corrige, se aprueba y puede cargar un segundo informe de avance", async () => {
    const v2 = await subir("INFORME_AVANCE");
    expect(v2.status).toBe(201);
    expect((await revisar(v2.body.id, "APROBADO")).status).toBe(200);
    const segundo = await subir("INFORME_AVANCE");
    expect(segundo.status).toBe(201);
    expect((await revisar(segundo.body.id, "APROBADO")).status).toBe(200);
  });

  test("sin informe final aprobado la práctica no pasa a evaluación", async () => {
    const r = await aEvaluacion();
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("informe final");
  });

  test("informe final: con uno en revisión no se cargan más documentos", async () => {
    const final = await subir("INFORME_FINAL");
    expect(final.status).toBe(201);
    expect((await subir("INFORME_FINAL")).status).toBe(409);
    expect((await subir("INFORME_AVANCE")).status).toBe(409);
    expect((await aEvaluacion()).status).toBe(409); // aún no está aprobado
    expect((await revisar(final.body.id, "APROBADO")).status).toBe(200);
  });

  test("con el informe final aprobado coordinación pasa la práctica a evaluación", async () => {
    const r = await aEvaluacion();
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe("EN_EVALUACION");
    expect((await prisma.practica.findUniqueOrThrow({ where: { id: practica.practicaId } })).fechaFin).not.toBeNull();
    expect((await subir("INFORME_AVANCE")).status).toBe(409);
  });

  test("la empresa del practicante ve los informes; otra empresa no", async () => {
    const doc = await prisma.documento.findFirstOrThrow({ where: { practicaId: practica.practicaId, tipo: "INFORME_FINAL" } });
    expect((await api().get(`/api/documentos/${doc.id}/archivo`).set(auth(empresa.token))).status).toBe(200);
    const intrusa = await crearEmpresa();
    expect((await api().get(`/api/documentos/${doc.id}/archivo`).set(auth(intrusa.token))).status).toBe(403);
  });

  test("cada carga y revisión queda en la bitácora", async () => {
    const acciones = await prisma.bitacora.groupBy({ by: ["accion"], where: { entidad: "Documento" }, _count: true });
    const cuenta = Object.fromEntries(acciones.map((a) => [a.accion, a._count]));
    expect(cuenta.SUBE_DOCUMENTO).toBe(4);
    expect(cuenta.DOCUMENTO_APROBADO).toBe(3);
    expect(cuenta.DOCUMENTO_DEVUELTO).toBe(1);
  });
});
