// Actividad 4 · HU-16: rúbricas de evaluación, nota final (RN-08) y paz y salvo (RF-21).
import { notaFinal, notaRubrica } from "../src/modulos/evaluaciones/rubricas";
import { api, auth, crearCoordinador, crearEmpresa, crearEstudiante, crearOferta, crearPrograma, limpiarBD, prisma } from "./helpers";

afterAll(() => prisma.$disconnect());

const RUBRICA_EMPRESA = { conocimientos: 4.5, calidad: 4.0, responsabilidad: 5.0, comunicacion: 4.0, iniciativa: 4.5 }; // 4,40
const RUBRICA_COORD = { plan: 4.0, seguimiento: 4.5, informeFinal: 4.0, aporte: 4.5 }; // 4,25

async function practicaEn(estado: "EN_EJECUCION" | "EN_EVALUACION", empresaId: number, programaId: number, estudianteId: number) {
  const oferta = await crearOferta(empresaId, programaId);
  const p = await prisma.postulacion.create({ data: { estudianteId, ofertaId: oferta.id, estado, hojaVidaRuta: "ejemplos/cv.pdf" } });
  const practica = await prisma.practica.create({ data: { postulacionId: p.id, fechaInicio: new Date(Date.now() - 90 * 86_400_000), fechaFin: new Date() } });
  return { postulacionId: p.id, practicaId: practica.id };
}

describe("HU-16 Cálculo de notas (unitaria)", () => {
  test("la nota de una rúbrica es el promedio de sus criterios", () => {
    expect(notaRubrica(RUBRICA_EMPRESA)).toBe(4.4);
    expect(notaRubrica(RUBRICA_COORD)).toBe(4.25);
  });
  test("RN-08: sin las dos evaluaciones no hay nota final; con ambas se ponderan 50/50", () => {
    expect(notaFinal({ EMPRESA: 4.4 })).toBeNull();
    expect(notaFinal({ COORDINACION: 4.25 })).toBeNull();
    expect(notaFinal({ EMPRESA: 4.4, COORDINACION: 4.25 })).toBe(4.33);
  });
});

describe("HU-16 Evaluación del practicante y paz y salvo", () => {
  let coord: string;
  let empresa: { id: number; token: string };
  let est: { id: number; token: string };
  let programaId: number;
  let practica: { postulacionId: number; practicaId: number };
  const evaluar = (t: string, criterios: object, extra: object = {}, id = practica.practicaId) =>
    api().post(`/api/practicas/${id}/evaluaciones`).set(auth(t)).send({ criterios, ...extra });
  const finalizar = (id = practica.postulacionId) => api().patch(`/api/postulaciones/${id}/estado`).set(auth(coord)).send({ estado: "FINALIZADA" });

  beforeAll(async () => {
    await limpiarBD();
    coord = await crearCoordinador();
    programaId = (await crearPrograma()).id;
    empresa = await crearEmpresa();
    est = await crearEstudiante(programaId, { correo: "valentina@test.co" });
    practica = await practicaEn("EN_EVALUACION", empresa.id, programaId, est.id);
  });

  test("las rúbricas y los pesos se consultan desde la API", async () => {
    const r = await api().get("/api/evaluaciones/rubricas").set(auth(est.token));
    expect(r.status).toBe(200);
    expect(r.body.rubricas.EMPRESA.criterios).toHaveLength(5);
    expect(r.body.rubricas.COORDINACION.criterios).toHaveLength(4);
    expect(r.body.pesos).toEqual({ EMPRESA: 0.5, COORDINACION: 0.5 });
  });

  test("solo se evalúa una práctica En evaluación", async () => {
    const otro = await crearEstudiante(programaId);
    const enEjecucion = await practicaEn("EN_EJECUCION", empresa.id, programaId, otro.id);
    const r = await evaluar(empresa.token, RUBRICA_EMPRESA, {}, enEjecucion.practicaId);
    expect(r.status).toBe(409);
  });

  test("el estudiante y otra empresa no pueden evaluar", async () => {
    expect((await evaluar(est.token, RUBRICA_EMPRESA)).status).toBe(403);
    const intrusa = await crearEmpresa();
    expect((await evaluar(intrusa.token, RUBRICA_EMPRESA)).status).toBe(403);
  });

  test("la rúbrica exige todos los criterios, en escala de 0,0 a 5,0 con un decimal", async () => {
    const { iniciativa: _, ...incompleta } = RUBRICA_EMPRESA;
    expect((await evaluar(empresa.token, incompleta)).status).toBe(400);
    expect((await evaluar(empresa.token, { ...RUBRICA_EMPRESA, calidad: 5.5 })).status).toBe(400);
    expect((await evaluar(empresa.token, { ...RUBRICA_EMPRESA, calidad: 4.25 })).status).toBe(400);
    expect((await evaluar(empresa.token, { ...RUBRICA_EMPRESA, puntualidad: 4 })).status).toBe(400);
  });

  test("RF-19: la empresa registra su rúbrica una sola vez y se avisa a coordinación", async () => {
    const r = await evaluar(empresa.token, RUBRICA_EMPRESA, { fortalezas: "Muy buena disposición", aspectosMejorar: "Documentar mejor el código" });
    expect(r.status).toBe(201);
    expect(Number(r.body.nota)).toBe(4.4);
    expect((await evaluar(empresa.token, RUBRICA_EMPRESA)).status).toBe(409);
    const avisos = (await api().get("/api/notificaciones").set(auth(coord))).body.avisos;
    expect(avisos[0].mensaje).toContain("Falta la evaluación académica");
  });

  test("el estudiante no ve las evaluaciones antes de finalizar", async () => {
    const p = await api().get(`/api/postulaciones/${practica.postulacionId}`).set(auth(est.token));
    expect(p.body.practica.evaluaciones).toEqual([]);
    const coordVe = await api().get(`/api/postulaciones/${practica.postulacionId}`).set(auth(coord));
    expect(coordVe.body.practica.evaluaciones).toHaveLength(1);
  });

  test("RN-08: sin la evaluación académica no se finaliza", async () => {
    const r = await finalizar();
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("RN-08");
  });

  test("RF-20 y RN-08: con las dos evaluaciones se consolida la nota y se expide el paz y salvo", async () => {
    expect((await evaluar(coord, RUBRICA_COORD)).status).toBe(201);
    const r = await finalizar();
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe("FINALIZADA");

    const p = await prisma.practica.findUniqueOrThrow({ where: { id: practica.practicaId } });
    expect(Number(p.notaFinal)).toBe(4.33);
    expect(p.pazYSalvoCodigo).toMatch(/^[0-9a-f-]{36}$/);

    const aviso = (await api().get("/api/notificaciones").set(auth(est.token))).body.avisos[0];
    expect(aviso.titulo).toBe("Su postulación está Finalizada");
    expect(aviso.mensaje).toContain("Nota final: 4.33");
  });

  test("al finalizar, el estudiante ve sus dos evaluaciones", async () => {
    const r = await api().get(`/api/practicas/${practica.practicaId}/evaluaciones`).set(auth(est.token));
    expect(r.body.evaluaciones.map((e: { tipo: string }) => e.tipo).sort()).toEqual(["COORDINACION", "EMPRESA"]);
    expect(Number(r.body.notaFinal)).toBe(4.33);
  });

  test("RF-21: el paz y salvo se descarga en PDF; otro estudiante no puede", async () => {
    const r = await api().get(`/api/practicas/${practica.practicaId}/paz-y-salvo`).set(auth(est.token)).buffer(true);
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toBe("application/pdf");
    expect(r.body.subarray(0, 5).toString()).toBe("%PDF-");
    const otro = await crearEstudiante(programaId);
    expect((await api().get(`/api/practicas/${practica.practicaId}/paz-y-salvo`).set(auth(otro.token))).status).toBe(403);
  });

  test("cualquiera verifica el paz y salvo con su código, sin ver la nota", async () => {
    const { pazYSalvoCodigo } = await prisma.practica.findUniqueOrThrow({ where: { id: practica.practicaId } });
    const r = await api().get(`/api/paz-y-salvo/verificar/${pazYSalvoCodigo}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ valido: true, estudiante: "Estudiante de prueba", programa: "Ingeniería de Sistemas" });
    expect(r.body.nota).toBeUndefined();
    expect((await api().get("/api/paz-y-salvo/verificar/00000000-0000-4000-8000-000000000000")).status).toBe(404);
    expect((await api().get("/api/paz-y-salvo/verificar/no-es-un-codigo")).status).toBe(400);
  });

  test("con nota final menor a 3,0 la práctica finaliza sin paz y salvo", async () => {
    const otro = await crearEstudiante(programaId);
    const baja = await practicaEn("EN_EVALUACION", empresa.id, programaId, otro.id);
    await evaluar(empresa.token, { conocimientos: 2.5, calidad: 2.5, responsabilidad: 3.0, comunicacion: 2.5, iniciativa: 2.5 }, {}, baja.practicaId);
    await evaluar(coord, { plan: 3.0, seguimiento: 2.5, informeFinal: 2.5, aporte: 3.0 }, {}, baja.practicaId);
    expect((await finalizar(baja.postulacionId)).status).toBe(200);
    const p = await prisma.practica.findUniqueOrThrow({ where: { id: baja.practicaId } });
    expect(Number(p.notaFinal)).toBeLessThan(3);
    expect(p.pazYSalvoCodigo).toBeNull();
    expect((await api().get(`/api/practicas/${baja.practicaId}/paz-y-salvo`).set(auth(otro.token))).status).toBe(409);
  });
});
