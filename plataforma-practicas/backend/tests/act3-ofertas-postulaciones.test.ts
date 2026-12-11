// Actividad 3 · HU-08 a HU-13: ofertas, postulaciones y flujo de estados.
import { accionesDisponibles, puedeCambiarA, TRANSICIONES } from "../src/modulos/postulaciones/estados";
import {
  api,
  auth,
  bandejaPruebas,
  crearCoordinador,
  crearEmpresa,
  crearEstudiante,
  crearOferta,
  crearPrograma,
  enDias,
  limpiarBD,
  PDF,
  prisma,
} from "./helpers";

afterAll(() => prisma.$disconnect());

const nuevaOferta = (programaIds: number[]) => ({
  titulo: "Practicante de analítica de datos",
  descripcion: "Apoyo en la construcción de tableros e informes de gestión para la gerencia.",
  perfil: "Estudiante con conocimientos de SQL y Excel.",
  modalidad: "REMOTA",
  ciudad: "Pamplona",
  cupos: 1,
  fechaLimite: enDias(10).toISOString(),
  programaIds,
});

describe("Máquina de estados (unitaria)", () => {
  test("solo la empresa preselecciona y acepta; solo coordinación verifica y autoriza", () => {
    expect(puedeCambiarA("POSTULADO", "EN_REVISION", "COORDINADOR")).toBe(true);
    expect(puedeCambiarA("POSTULADO", "EN_REVISION", "EMPRESA")).toBe(false);
    expect(puedeCambiarA("EN_REVISION", "PRESELECCIONADO", "EMPRESA")).toBe(true);
    expect(puedeCambiarA("PRESELECCIONADO", "ACEPTADO", "COORDINADOR")).toBe(false);
    expect(puedeCambiarA("ACEPTADO", "EN_EJECUCION", "COORDINADOR")).toBe(true);
  });

  test("no se puede saltar pasos ni salir de un estado final", () => {
    expect(puedeCambiarA("POSTULADO", "ACEPTADO", "EMPRESA")).toBe(false);
    expect(puedeCambiarA("POSTULADO", "EN_EJECUCION", "COORDINADOR")).toBe(false);
    expect(Object.keys(TRANSICIONES.FINALIZADA)).toHaveLength(0);
    expect(Object.keys(TRANSICIONES.CERRADA)).toHaveLength(0);
  });

  test("el estudiante solo puede retirar su postulación antes de ser aceptado", () => {
    expect(accionesDisponibles("POSTULADO", "ESTUDIANTE")).toEqual(["CERRADA"]);
    expect(accionesDisponibles("ACEPTADO", "ESTUDIANTE")).toEqual([]);
  });
});

describe("HU-08 Publicación de ofertas", () => {
  let programaId: number;
  beforeAll(async () => {
    await limpiarBD();
    await crearCoordinador();
    programaId = (await crearPrograma()).id;
  });

  test("RN-03: una empresa pendiente no publica", async () => {
    const e = await crearEmpresa({ estado: "PENDIENTE" });
    const r = await api().post("/api/ofertas").set(auth(e.token)).send(nuevaOferta([programaId]));
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("aprobada");
  });

  test("RN-03: sin convenio vigente no publica", async () => {
    const e = await crearEmpresa({ convenio: false });
    const r = await api().post("/api/ofertas").set(auth(e.token)).send(nuevaOferta([programaId]));
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("convenio");
  });

  test("aprobada y con convenio vigente publica la oferta", async () => {
    const e = await crearEmpresa();
    const r = await api().post("/api/ofertas").set(auth(e.token)).send(nuevaOferta([programaId]));
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe("ABIERTA");
    expect(r.body.cuposDisponibles).toBe(1);
  });

  test("la fecha límite debe ser futura", async () => {
    const e = await crearEmpresa();
    const r = await api().post("/api/ofertas").set(auth(e.token)).send({ ...nuevaOferta([programaId]), fechaLimite: enDias(-1).toISOString() });
    expect(r.status).toBe(400);
  });

  test("una empresa no edita ni cierra ofertas de otra", async () => {
    const duena = await crearEmpresa();
    const intrusa = await crearEmpresa();
    const o = await crearOferta(duena.id, programaId);
    expect((await api().patch(`/api/ofertas/${o.id}`).set(auth(intrusa.token)).send({ cupos: 5 })).status).toBe(403);
    expect((await api().patch(`/api/ofertas/${o.id}/cerrar`).set(auth(intrusa.token))).status).toBe(403);
  });
});

describe("HU-09 Consulta de ofertas", () => {
  let est: { token: string };
  let sistemas: number;
  let industrial: number;
  beforeAll(async () => {
    await limpiarBD();
    sistemas = (await crearPrograma("Sistemas")).id;
    industrial = (await crearPrograma("Industrial")).id;
    const e = await crearEmpresa();
    await crearOferta(e.id, sistemas);
    await crearOferta(e.id, industrial);
    const vencida = await crearOferta(e.id, sistemas);
    await prisma.oferta.update({ where: { id: vencida.id }, data: { fechaLimite: new Date(Date.now() - 60_000) } });
    est = await crearEstudiante(sistemas);
  });

  test("RN-04: el estudiante solo ve ofertas abiertas; las vencidas se cierran solas", async () => {
    const r = await api().get("/api/ofertas").set(auth(est.token));
    expect(r.status).toBe(200);
    expect(r.body).toHaveLength(2);
    expect(await prisma.oferta.count({ where: { estado: "CERRADA" } })).toBe(1);
  });

  test("filtra por programa y modalidad", async () => {
    const porPrograma = await api().get(`/api/ofertas?programaId=${industrial}`).set(auth(est.token));
    expect(porPrograma.body).toHaveLength(1);
    const porModalidad = await api().get("/api/ofertas?modalidad=REMOTA").set(auth(est.token));
    expect(porModalidad.body).toHaveLength(0);
  });
});

describe("HU-10 a HU-13 Flujo completo de una postulación", () => {
  let coord: string;
  let empresa: { id: number; token: string };
  let est: { id: number; token: string };
  let programaId: number;
  let ofertaId: number;
  let postulacionId: number;

  const cambiar = (t: string, estado: string, extra: object = {}) =>
    api().patch(`/api/postulaciones/${postulacionId}/estado`).set(auth(t)).send({ estado, ...extra });

  beforeAll(async () => {
    await limpiarBD();
    coord = await crearCoordinador();
    programaId = (await crearPrograma()).id;
    empresa = await crearEmpresa();
    est = await crearEstudiante(programaId, { correo: "laura@test.co" });
    ofertaId = (await crearOferta(empresa.id, programaId, 1)).id;
  });

  test("CU-03 alterno A: no cumple requisitos académicos (RN-01)", async () => {
    const debil = await crearEstudiante(programaId, { creditos: 90, promedio: 3.0 });
    const r = await api().post(`/api/ofertas/${ofertaId}/postulaciones`).set(auth(debil.token));
    expect(r.status).toBe(422);
    expect(r.body.detalles).toHaveLength(2);
  });

  test("HU-04: con el perfil incompleto no puede postularse", async () => {
    const incompleto = await crearEstudiante(programaId, { completo: false });
    const r = await api().post(`/api/ofertas/${ofertaId}/postulaciones`).set(auth(incompleto.token));
    expect(r.status).toBe(409);
  });

  test("CU-03 alterno B: el archivo debe ser PDF", async () => {
    const r = await api()
      .post(`/api/ofertas/${ofertaId}/postulaciones`)
      .set(auth(est.token))
      .attach("hojaVida", Buffer.from("texto"), { filename: "cv.txt", contentType: "text/plain" });
    expect(r.status).toBe(400);
  });

  test("CU-03 flujo principal: queda en Postulado, con historial y avisos", async () => {
    const r = await api()
      .post(`/api/ofertas/${ofertaId}/postulaciones`)
      .set(auth(est.token))
      .attach("soporte", PDF, { filename: "certificado.pdf", contentType: "application/pdf" });
    expect(r.status).toBe(201);
    expect(r.body.estado).toBe("POSTULADO");
    postulacionId = r.body.id;
    expect(await prisma.historialEstado.count({ where: { postulacionId } })).toBe(1);
    expect(bandejaPruebas.some((c) => c.para === "coord@test.co" && c.asunto.includes("Nueva postulación"))).toBe(true);
  });

  test("no se puede postular dos veces a la misma oferta", async () => {
    expect((await api().post(`/api/ofertas/${ofertaId}/postulaciones`).set(auth(est.token))).status).toBe(409);
  });

  test("una transición fuera del diagrama se bloquea", async () => {
    expect((await cambiar(empresa.token, "ACEPTADO")).status).toBe(409);
    expect((await cambiar(coord, "EN_EJECUCION")).status).toBe(409);
  });

  test("HU-11: coordinación verifica requisitos y pasa a En revisión", async () => {
    const r = await cambiar(coord, "EN_REVISION");
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe("EN_REVISION");
  });

  test("HU-12: la empresa preselecciona con fecha de entrevista y el estudiante recibe correo", async () => {
    const fecha = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const r = await cambiar(empresa.token, "PRESELECCIONADO", { fechaEntrevista: fecha });
    expect(r.status).toBe(200);
    expect(r.body.fechaEntrevista).toBe(fecha);
    expect(bandejaPruebas.some((c) => c.para === "laura@test.co" && c.texto.includes("Entrevista programada"))).toBe(true);
  });

  test("HU-12 y RN-05: al aceptar, las otras postulaciones abiertas del estudiante se cancelan", async () => {
    const otraEmpresa = await crearEmpresa();
    const otraOferta = await crearOferta(otraEmpresa.id, programaId);
    const otra = await api().post(`/api/ofertas/${otraOferta.id}/postulaciones`).set(auth(est.token));
    expect(otra.status).toBe(201);

    const r = await cambiar(empresa.token, "ACEPTADO");
    expect(r.status).toBe(200);
    const cancelada = await prisma.postulacion.findUniqueOrThrow({ where: { id: otra.body.id } });
    expect(cancelada.estado).toBe("CERRADA");
    expect(cancelada.causaCierre).toContain("RN-05");
  });

  test("RN-04: al llenar el único cupo, la oferta se cierra", async () => {
    expect((await prisma.oferta.findUniqueOrThrow({ where: { id: ofertaId } })).estado).toBe("CERRADA");
  });

  test("RN-02: con una práctica asignada no puede postularse a otra oferta", async () => {
    const e = await crearEmpresa();
    const o = await crearOferta(e.id, programaId);
    expect((await api().post(`/api/ofertas/${o.id}/postulaciones`).set(auth(est.token))).status).toBe(409);
  });

  test("HU-13 y RN-06: sin plan de trabajo aprobado no se autoriza el inicio", async () => {
    const r = await cambiar(coord, "EN_EJECUCION");
    expect(r.status).toBe(409);
    expect(r.body.error).toContain("plan de trabajo");
  });

  test("HU-13: plan devuelto, corregido y aprobado; luego coordinación autoriza el inicio", async () => {
    const practica = await prisma.practica.findUniqueOrThrow({ where: { postulacionId } });
    const subir = () =>
      api()
        .post(`/api/practicas/${practica.id}/documentos`)
        .set(auth(est.token))
        .field("tipo", "PLAN_TRABAJO")
        .attach("archivo", PDF, { filename: "plan.pdf", contentType: "application/pdf" });

    const v1 = await subir();
    expect(v1.status).toBe(201);
    expect((await subir()).status).toBe(409); // ya hay uno en revisión

    const sinObs = await api().patch(`/api/documentos/${v1.body.id}`).set(auth(coord)).send({ estado: "DEVUELTO" });
    expect(sinObs.status).toBe(400);
    await api().patch(`/api/documentos/${v1.body.id}`).set(auth(coord)).send({ estado: "DEVUELTO", observaciones: "Falta el cronograma" });

    const v2 = await subir();
    expect(v2.status).toBe(201);
    await api().patch(`/api/documentos/${v2.body.id}`).set(auth(coord)).send({ estado: "APROBADO" });

    const r = await cambiar(coord, "EN_EJECUCION");
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe("EN_EJECUCION");
    expect((await prisma.practica.findUniqueOrThrow({ where: { postulacionId } })).fechaInicio).not.toBeNull();
  });

  test("RN-09: el historial guarda cada paso con usuario y fecha, y el estudiante lo consulta", async () => {
    const r = await api().get(`/api/postulaciones/${postulacionId}`).set(auth(est.token));
    expect(r.status).toBe(200);
    expect(r.body.historial.map((h: { nuevo: string }) => h.nuevo)).toEqual(["POSTULADO", "EN_REVISION", "PRESELECCIONADO", "ACEPTADO", "EN_EJECUCION"]);
    expect(r.body.historial.every((h: { usuario: { nombre: string }; fechaHora: string }) => h.usuario.nombre && h.fechaHora)).toBe(true);
  });

  test("otra empresa no ve ni modifica la postulación", async () => {
    const intrusa = await crearEmpresa();
    expect((await api().get(`/api/postulaciones/${postulacionId}`).set(auth(intrusa.token))).status).toBe(403);
    expect((await cambiar(intrusa.token, "CERRADA", { causa: "Intento indebido" })).status).toBe(403);
  });
});

describe("RN-07 Cierre con causa", () => {
  let est: { token: string };
  let postulacionId: number;
  beforeAll(async () => {
    await limpiarBD();
    const programaId = (await crearPrograma()).id;
    const e = await crearEmpresa();
    est = await crearEstudiante(programaId);
    const o = await crearOferta(e.id, programaId);
    postulacionId = (await api().post(`/api/ofertas/${o.id}/postulaciones`).set(auth(est.token))).body.id;
  });

  test("cerrar sin causa se rechaza", async () => {
    const r = await api().patch(`/api/postulaciones/${postulacionId}/estado`).set(auth(est.token)).send({ estado: "CERRADA" });
    expect(r.status).toBe(400);
  });

  test("el estudiante retira su postulación con causa", async () => {
    const r = await api()
      .patch(`/api/postulaciones/${postulacionId}/estado`)
      .set(auth(est.token))
      .send({ estado: "CERRADA", causa: "Consiguió práctica por su cuenta" });
    expect(r.status).toBe(200);
    expect(r.body.causaCierre).toBe("Consiguió práctica por su cuenta");
  });
});
