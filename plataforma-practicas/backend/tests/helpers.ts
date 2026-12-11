import bcrypt from "bcryptjs";
import request from "supertest";
import { crearApp } from "../src/app";
import { bandejaPruebas } from "../src/lib/correo";
import { prisma } from "../src/lib/prisma";

export const app = crearApp();
export const api = () => request(app);
export { bandejaPruebas, prisma };

export const CONTRASENA = "Clave2026";
const hash = bcrypt.hashSync(CONTRASENA, 4);

export const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF");

export async function limpiarBD() {
  const tablas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tablas.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  bandejaPruebas.length = 0;
}

export const enDias = (dias: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + dias));
};

export async function token(correo: string) {
  const r = await api().post("/api/auth/login").send({ correo, contrasena: CONTRASENA });
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesión con ${correo}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token as string;
}

export function crearPrograma(nombre = "Ingeniería de Sistemas") {
  return prisma.programa.create({ data: { nombre, creditosMinimos: 120, promedioMinimo: 3.3 } });
}

export async function crearCoordinador(correo = "coord@test.co") {
  await prisma.usuario.create({ data: { correo, nombre: "Coordinadora", rol: "COORDINADOR", contrasenaHash: hash, coordinador: { create: {} } } });
  return token(correo);
}

export async function crearEstudiante(
  programaId: number,
  opciones: { correo?: string; creditos?: number; promedio?: number; completo?: boolean } = {},
) {
  const correo = opciones.correo ?? `est${Math.random().toString(36).slice(2, 8)}@test.co`;
  const completo = opciones.completo ?? true;
  const u = await prisma.usuario.create({
    data: {
      correo,
      nombre: "Estudiante de prueba",
      rol: "ESTUDIANTE",
      contrasenaHash: hash,
      estudiante: {
        create: {
          codigo: correo.split("@")[0],
          programaId,
          creditos: opciones.creditos ?? 140,
          promedio: opciones.promedio ?? 4.0,
          semestre: completo ? 9 : null,
          telefono: completo ? "3001234567" : null,
          hojaVidaRuta: completo ? "ejemplos/cv.pdf" : null,
        },
      },
    },
  });
  return { id: u.id, token: await token(correo) };
}

export async function crearEmpresa(opciones: { estado?: "PENDIENTE" | "APROBADA"; convenio?: boolean; correo?: string; nit?: string } = {}) {
  const correo = opciones.correo ?? `emp${Math.random().toString(36).slice(2, 8)}@test.co`;
  const empresa = await prisma.empresa.create({
    data: {
      nit: opciones.nit ?? `9${Math.floor(Math.random() * 1e8)}-1`,
      razonSocial: "Empresa de Prueba S.A.S.",
      sector: "PRIVADO",
      direccion: "Calle 1 # 2-3",
      telefono: "6075551234",
      estado: opciones.estado ?? "APROBADA",
      usuarios: {
        create: { cargo: "Gerente", esTutor: true, usuario: { create: { correo, nombre: "Representante", rol: "EMPRESA", contrasenaHash: hash } } },
      },
    },
  });
  if (opciones.convenio ?? true) {
    await prisma.convenio.create({
      data: { empresaId: empresa.id, numero: `CONV-${empresa.id}-${Date.now()}`, fechaInicio: enDias(-30), fechaFin: enDias(300), soporteRuta: "ejemplos/c.pdf" },
    });
  }
  return { id: empresa.id, token: await token(correo) };
}

export async function crearOferta(empresaId: number, programaId: number, cupos = 2) {
  return prisma.oferta.create({
    data: {
      empresaId,
      titulo: "Practicante de desarrollo",
      descripcion: "Desarrollo de aplicaciones web internas para la empresa.",
      perfil: "Estudiante con bases de programación.",
      modalidad: "HIBRIDA",
      ciudad: "Cúcuta",
      cupos,
      fechaLimite: enDias(20),
      programas: { connect: [{ id: programaId }] },
    },
  });
}

export const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
