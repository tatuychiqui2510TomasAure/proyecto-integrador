// Actividad 2 · HU-01, HU-02, HU-03: inicio de sesión, recuperación y administración de cuentas.
import jwt from "jsonwebtoken";
import { api, auth, bandejaPruebas, CONTRASENA, crearCoordinador, crearEstudiante, crearPrograma, limpiarBD, prisma } from "./helpers";

afterAll(() => prisma.$disconnect());

describe("HU-01 Inicio de sesión", () => {
  let programaId: number;
  beforeAll(async () => {
    await limpiarBD();
    programaId = (await crearPrograma()).id;
    await crearEstudiante(programaId, { correo: "laura@test.co" });
  });

  test("con datos correctos devuelve token y el perfil con su rol", async () => {
    const r = await api().post("/api/auth/login").send({ correo: "LAURA@test.co", contrasena: CONTRASENA });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeDefined();
    expect(r.body.usuario.rol).toBe("ESTUDIANTE");
    expect(r.body.usuario).not.toHaveProperty("contrasenaHash");
  });

  test("con datos erróneos no revela cuál falló", async () => {
    const malaClave = await api().post("/api/auth/login").send({ correo: "laura@test.co", contrasena: "otra" });
    const noExiste = await api().post("/api/auth/login").send({ correo: "nadie@test.co", contrasena: CONTRASENA });
    expect(malaClave.status).toBe(401);
    expect(noExiste.status).toBe(401);
    expect(malaClave.body.error).toBe(noExiste.body.error);
  });

  test("las contraseñas se guardan con bcrypt, nunca en texto plano", async () => {
    const u = await prisma.usuario.findUniqueOrThrow({ where: { correo: "laura@test.co" } });
    expect(u.contrasenaHash).toMatch(/^\$2[aby]\$/);
    expect(u.contrasenaHash).not.toContain(CONTRASENA);
  });

  test("el token dura 30 minutos y se renueva con cada petición", async () => {
    const { body } = await api().post("/api/auth/login").send({ correo: "laura@test.co", contrasena: CONTRASENA });
    const carga = jwt.decode(body.token) as { exp: number; iat: number };
    expect(carga.exp - carga.iat).toBe(30 * 60);
    const r = await api().get("/api/auth/yo").set(auth(body.token));
    expect(r.status).toBe(200);
    expect(r.headers["x-token-renovado"]).toBeDefined();
  });

  test("un token vencido o alterado se rechaza", async () => {
    const vencido = jwt.sign({ rol: "ESTUDIANTE" }, process.env.JWT_SECRET!, { subject: "1", expiresIn: -10 });
    const falso = jwt.sign({ rol: "COORDINADOR" }, "otro-secreto", { subject: "1" });
    expect((await api().get("/api/auth/yo").set(auth(vencido))).status).toBe(401);
    expect((await api().get("/api/auth/yo").set(auth(falso))).status).toBe(401);
    expect((await api().get("/api/auth/yo")).status).toBe(401);
  });

  test("cada intento queda en la bitácora", async () => {
    const fallidos = await prisma.bitacora.count({ where: { accion: "LOGIN_FALLIDO" } });
    const exitosos = await prisma.bitacora.count({ where: { accion: "LOGIN" } });
    expect(fallidos).toBeGreaterThanOrEqual(1);
    expect(exitosos).toBeGreaterThanOrEqual(1);
  });
});

describe("HU-02 Recuperación de contraseña", () => {
  beforeAll(async () => {
    await limpiarBD();
    await crearEstudiante((await crearPrograma()).id, { correo: "olvido@test.co" });
  });

  const enlaceDelCorreo = () => {
    const correo = bandejaPruebas.filter((c) => c.para === "olvido@test.co").at(-1)!;
    return correo.texto.match(/token=([a-f0-9]+)/)![1];
  };

  test("responde igual exista o no el correo", async () => {
    const existe = await api().post("/api/auth/recuperar").send({ correo: "olvido@test.co" });
    const noExiste = await api().post("/api/auth/recuperar").send({ correo: "fantasma@test.co" });
    expect(existe.status).toBe(200);
    expect(existe.body).toEqual(noExiste.body);
    expect(bandejaPruebas.some((c) => c.para === "fantasma@test.co")).toBe(false);
  });

  test("el enlace cambia la contraseña y solo sirve una vez", async () => {
    await api().post("/api/auth/recuperar").send({ correo: "olvido@test.co" });
    const t = enlaceDelCorreo();
    const r = await api().post("/api/auth/restablecer").send({ token: t, contrasena: "NuevaClave99" });
    expect(r.status).toBe(200);
    expect((await api().post("/api/auth/login").send({ correo: "olvido@test.co", contrasena: "NuevaClave99" })).status).toBe(200);
    expect((await api().post("/api/auth/login").send({ correo: "olvido@test.co", contrasena: CONTRASENA })).status).toBe(401);
    expect((await api().post("/api/auth/restablecer").send({ token: t, contrasena: "OtraClave11" })).status).toBe(400);
  });

  test("el enlace vence en 1 hora", async () => {
    await api().post("/api/auth/recuperar").send({ correo: "olvido@test.co" });
    const t = enlaceDelCorreo();
    await prisma.tokenRecuperacion.updateMany({ where: { usadoEn: null }, data: { expira: new Date(Date.now() - 1000) } });
    expect((await api().post("/api/auth/restablecer").send({ token: t, contrasena: "NuevaClave77" })).status).toBe(400);
  });

  test("exige una contraseña segura", async () => {
    await api().post("/api/auth/recuperar").send({ correo: "olvido@test.co" });
    const r = await api().post("/api/auth/restablecer").send({ token: enlaceDelCorreo(), contrasena: "corta" });
    expect(r.status).toBe(400);
  });
});

describe("HU-03 Administración de cuentas", () => {
  let coord: string;
  let programaId: number;
  beforeAll(async () => {
    await limpiarBD();
    coord = await crearCoordinador();
    programaId = (await crearPrograma()).id;
  });

  test("coordinación crea un estudiante y este recibe el enlace para fijar su contraseña", async () => {
    const r = await api()
      .post("/api/usuarios")
      .set(auth(coord))
      .send({ rol: "ESTUDIANTE", nombre: "Pedro Pérez", correo: "pedro@test.co", codigo: "1094123", programaId, creditos: 130, promedio: 3.8 });
    expect(r.status).toBe(201);
    expect(r.body.rol).toBe("ESTUDIANTE");
    expect(r.body.estudiante.codigo).toBe("1094123");
    expect(bandejaPruebas.some((c) => c.para === "pedro@test.co" && /token=/.test(c.texto))).toBe(true);
  });

  test("no se repiten correos", async () => {
    const r = await api().post("/api/usuarios").set(auth(coord)).send({ rol: "COORDINADOR", nombre: "Otro", correo: "pedro@test.co" });
    expect(r.status).toBe(409);
  });

  test("una cuenta desactivada no puede iniciar sesión y su token deja de servir", async () => {
    const est = await crearEstudiante(programaId, { correo: "baja@test.co" });
    const r = await api().patch(`/api/usuarios/${est.id}/estado`).set(auth(coord)).send({ activo: false });
    expect(r.status).toBe(200);
    expect((await api().post("/api/auth/login").send({ correo: "baja@test.co", contrasena: CONTRASENA })).status).toBe(403);
    expect((await api().get("/api/auth/yo").set(auth(est.token))).status).toBe(401);
  });

  test("el coordinador no puede desactivarse a sí mismo", async () => {
    const yo = await api().get("/api/auth/yo").set(auth(coord));
    const r = await api().patch(`/api/usuarios/${yo.body.id}/estado`).set(auth(coord)).send({ activo: false });
    expect(r.status).toBe(409);
  });

  test("cada usuario tiene un solo rol: editar no lo cambia", async () => {
    const est = await prisma.usuario.findUniqueOrThrow({ where: { correo: "pedro@test.co" } });
    const r = await api().patch(`/api/usuarios/${est.id}`).set(auth(coord)).send({ rol: "COORDINADOR", creditos: 135 });
    expect(r.status).toBe(200);
    expect(r.body.rol).toBe("ESTUDIANTE");
    expect(r.body.estudiante.creditos).toBe(135);
  });
});
