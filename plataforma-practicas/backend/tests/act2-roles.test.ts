// Actividad 2 · RNF-01: matriz de permisos por rol (RBAC). Cada fila es una ruta y
// los roles que NO deben poder usarla reciben 403; sin token, 401.
import { api, auth, crearCoordinador, crearEmpresa, crearEstudiante, crearPrograma, limpiarBD, prisma } from "./helpers";

let tokens: Record<"ESTUDIANTE" | "EMPRESA" | "COORDINADOR", string>;
let otraEmpresaId: number;

beforeAll(async () => {
  await limpiarBD();
  const programa = await crearPrograma();
  const empresa = await crearEmpresa();
  otraEmpresaId = (await crearEmpresa()).id;
  tokens = {
    COORDINADOR: await crearCoordinador(),
    ESTUDIANTE: (await crearEstudiante(programa.id)).token,
    EMPRESA: empresa.token,
  };
});
afterAll(() => prisma.$disconnect());

type Caso = [metodo: "get" | "post" | "patch", ruta: string, prohibidoPara: (keyof typeof tokens)[]];

const casos: Caso[] = [
  ["get", "/api/usuarios", ["ESTUDIANTE", "EMPRESA"]],
  ["post", "/api/usuarios", ["ESTUDIANTE", "EMPRESA"]],
  ["patch", "/api/usuarios/1/estado", ["ESTUDIANTE", "EMPRESA"]],
  ["post", "/api/programas", ["ESTUDIANTE", "EMPRESA"]],
  ["get", "/api/empresas", ["ESTUDIANTE", "EMPRESA"]],
  ["patch", "/api/empresas/1/estado", ["ESTUDIANTE", "EMPRESA"]],
  ["get", "/api/convenios", ["ESTUDIANTE"]],
  ["post", "/api/convenios", ["ESTUDIANTE", "EMPRESA"]],
  ["get", "/api/estudiantes/yo", ["EMPRESA", "COORDINADOR"]],
  ["post", "/api/ofertas", ["ESTUDIANTE", "COORDINADOR"]],
  ["post", "/api/ofertas/1/postulaciones", ["EMPRESA", "COORDINADOR"]],
  ["get", "/api/ofertas/1/postulaciones", ["ESTUDIANTE"]],
  ["patch", "/api/documentos/1", ["ESTUDIANTE", "EMPRESA"]],
];

describe.each(casos)("%s %s", (metodo, ruta, prohibidoPara) => {
  test("sin token responde 401", async () => {
    expect((await api()[metodo](ruta)).status).toBe(401);
  });
  test.each(prohibidoPara)("el rol %s recibe 403", async (rol) => {
    expect((await api()[metodo](ruta).set(auth(tokens[rol]))).status).toBe(403);
  });
});

test("una empresa no puede ver los datos de otra empresa", async () => {
  expect((await api().get(`/api/empresas/${otraEmpresaId}`).set(auth(tokens.EMPRESA))).status).toBe(403);
});

test("un estudiante no puede ver la hoja de vida de otro", async () => {
  const otro = await prisma.usuario.findFirstOrThrow({ where: { rol: "COORDINADOR" } });
  expect((await api().get(`/api/estudiantes/${otro.id + 999}/hoja-vida`).set(auth(tokens.ESTUDIANTE))).status).toBe(403);
});
