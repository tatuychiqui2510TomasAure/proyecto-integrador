// Actividad 4 · HU-15: avisos dentro de la plataforma e historial de la práctica.
import { api, auth, bandejaPruebas, crearCoordinador, crearEmpresa, crearEstudiante, crearOferta, crearPrograma, limpiarBD, PDF, prisma } from "./helpers";

afterAll(() => prisma.$disconnect());

const avisosDe = (t: string) => api().get("/api/notificaciones").set(auth(t));

describe("HU-15 Avisos de cada cambio de estado", () => {
  let coord: string;
  let empresa: { id: number; token: string };
  let est: { id: number; token: string };
  let postulacionId: number;
  const cambiar = (t: string, estado: string, extra: object = {}) =>
    api().patch(`/api/postulaciones/${postulacionId}/estado`).set(auth(t)).send({ estado, ...extra });

  beforeAll(async () => {
    await limpiarBD();
    coord = await crearCoordinador();
    const programaId = (await crearPrograma()).id;
    empresa = await crearEmpresa({ correo: "rrhh@empresa.co" });
    est = await crearEstudiante(programaId, { correo: "sofia@test.co" });
    const oferta = await crearOferta(empresa.id, programaId);
    postulacionId = (await api().post(`/api/ofertas/${oferta.id}/postulaciones`).set(auth(est.token))).body.id;
  });

  test("sin sesión no se consultan avisos", async () => {
    expect((await api().get("/api/notificaciones")).status).toBe(401);
  });

  test("RNF-01: la consulta automática de avisos no renueva la sesión", async () => {
    const manual = await avisosDe(est.token);
    expect(manual.headers["x-token-renovado"]).toBeDefined();
    const automatica = await avisosDe(est.token).set("X-Segundo-Plano", "1");
    expect(automatica.status).toBe(200);
    expect(automatica.headers["x-token-renovado"]).toBeUndefined();
  });

  test("la nueva postulación avisa a coordinación y a la empresa en la plataforma", async () => {
    const c = await avisosDe(coord);
    expect(c.status).toBe(200);
    expect(c.body.noLeidas).toBe(1);
    expect(c.body.avisos[0]).toMatchObject({ titulo: "Nueva postulación para verificar", enlace: `/coordinacion/postulaciones?ver=${postulacionId}`, leidaEn: null });
    expect((await avisosDe(empresa.token)).body.avisos[0].titulo).toBe("Nueva postulación a su oferta");
    expect((await avisosDe(est.token)).body.noLeidas).toBe(0); // quien se postula no se avisa a sí mismo
  });

  test("un cambio de coordinación avisa al estudiante y a la empresa, no a quien lo hizo", async () => {
    bandejaPruebas.length = 0;
    expect((await cambiar(coord, "EN_REVISION")).status).toBe(200);

    const e = (await avisosDe(est.token)).body;
    expect(e.noLeidas).toBe(1);
    expect(e.avisos[0]).toMatchObject({ titulo: "Su postulación está En revisión", enlace: "/estudiante/postulaciones" });
    expect(e.avisos[0].mensaje).toContain("de Postulado a En revisión");

    const emp = (await avisosDe(empresa.token)).body;
    expect(emp.avisos[0].titulo).toBe("Postulación En revisión: Estudiante de prueba");
    expect(emp.avisos[0].enlace).toBe(`/empresa/postulantes?ver=${postulacionId}`);

    expect((await avisosDe(coord)).body.noLeidas).toBe(1); // solo el aviso de la postulación
    // RF-18: los mismos avisos también salen por correo.
    expect(bandejaPruebas.map((c) => c.para).sort()).toEqual(["rrhh@empresa.co", "sofia@test.co"]);
  });

  test("la fecha de la entrevista aparece en el aviso del estudiante", async () => {
    await cambiar(empresa.token, "PRESELECCIONADO", { fechaEntrevista: new Date(Date.now() + 86_400_000).toISOString() });
    const e = (await avisosDe(est.token)).body;
    expect(e.avisos[0].mensaje).toContain("Entrevista programada");
  });

  test("si el estudiante retira la postulación, se avisa a la empresa y a coordinación con la causa", async () => {
    await cambiar(est.token, "CERRADA", { causa: "Acepté otra oportunidad laboral" });
    const c = (await avisosDe(coord)).body.avisos[0];
    expect(c.titulo).toContain("Rechazada / Cancelada");
    expect(c.mensaje).toContain("Acepté otra oportunidad laboral");
    expect((await avisosDe(est.token)).body.avisos[0].titulo).not.toContain("Rechazada"); // no se avisa a sí mismo
  });

  test("cada usuario marca como leídos solo sus avisos", async () => {
    const mios = (await avisosDe(est.token)).body;
    const ajeno = (await avisosDe(coord)).body.avisos[0];
    expect((await api().patch(`/api/notificaciones/${ajeno.id}/leida`).set(auth(est.token))).status).toBe(404);

    const r = await api().patch(`/api/notificaciones/${mios.avisos[0].id}/leida`).set(auth(est.token));
    expect(r.status).toBe(200);
    expect(r.body.leidaEn).not.toBeNull();
    expect((await avisosDe(est.token)).body.noLeidas).toBe(mios.noLeidas - 1);

    const todas = await api().post("/api/notificaciones/leer-todas").set(auth(est.token));
    expect(todas.body.marcadas).toBe(mios.noLeidas - 1);
    expect((await avisosDe(est.token)).body.noLeidas).toBe(0);
    expect((await avisosDe(coord)).body.noLeidas).toBeGreaterThan(0); // los de otros no cambian
  });

  test("una cuenta desactivada no acumula avisos", async () => {
    await prisma.usuario.update({ where: { correo: "rrhh@empresa.co" }, data: { activo: false } });
    const antes = await prisma.notificacion.count({ where: { usuario: { correo: "rrhh@empresa.co" } } });
    const nueva = await crearEmpresa({ estado: "PENDIENTE" });
    await api().patch(`/api/empresas/${nueva.id}/estado`).set(auth(coord)).send({ estado: "APROBADA" });
    expect(await prisma.notificacion.count({ where: { usuario: { correo: "rrhh@empresa.co" } } })).toBe(antes);
    const aprobada = (await avisosDe(nueva.token)).body.avisos[0];
    expect(aprobada).toMatchObject({ titulo: "Registro de empresa aprobado", enlace: "/empresa/datos" });
  });
});

describe("HU-15 Historial con documentos revisados", () => {
  test("el detalle muestra quién revisó cada documento y cuándo, y el estudiante recibe el aviso", async () => {
    await limpiarBD();
    const coord = await crearCoordinador();
    const programaId = (await crearPrograma()).id;
    const empresa = await crearEmpresa();
    const est = await crearEstudiante(programaId);
    const oferta = await crearOferta(empresa.id, programaId);
    const p = await prisma.postulacion.create({ data: { estudianteId: est.id, ofertaId: oferta.id, estado: "ACEPTADO", hojaVidaRuta: "ejemplos/cv.pdf" } });
    const practica = await prisma.practica.create({ data: { postulacionId: p.id } });

    const doc = await api()
      .post(`/api/practicas/${practica.id}/documentos`)
      .set(auth(est.token))
      .field("tipo", "PLAN_TRABAJO")
      .attach("archivo", PDF, { filename: "plan.pdf", contentType: "application/pdf" });
    expect((await avisosDe(coord)).body.avisos[0].titulo).toBe("Plan de trabajo para revisar");

    await api().patch(`/api/documentos/${doc.body.id}`).set(auth(coord)).send({ estado: "APROBADO" });
    const detalle = await api().get(`/api/postulaciones/${p.id}`).set(auth(est.token));
    const d = detalle.body.practica.documentos[0];
    expect(d.revisadoPor.nombre).toBe("Coordinadora");
    expect(new Date(d.revisadoEn).getTime()).toBeGreaterThanOrEqual(new Date(d.subidoEn).getTime());
    expect((await avisosDe(est.token)).body.avisos[0].titulo).toBe("Su plan de trabajo fue aprobado");
  });
});
