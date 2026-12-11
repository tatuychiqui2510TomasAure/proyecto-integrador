// Datos de demostración. Contraseña de todas las cuentas: Practicas2026
// Los valores de créditos y promedio mínimos son supuestos del equipo hasta confirmar el reglamento (RN-01).
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import "dotenv/config";

const prisma = new PrismaClient();
const CONTRASENA = "Practicas2026";

/** PDF mínimo válido para los soportes de ejemplo. */
function pdfEjemplo(nombre: string) {
  const carpeta = path.resolve(process.env.UPLOADS_DIR ?? "uploads", "ejemplos");
  fs.mkdirSync(carpeta, { recursive: true });
  const contenido = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 44>>stream
BT /F1 14 Tf 20 70 Td (Documento de ejemplo) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R>>
%%EOF`;
  fs.writeFileSync(path.join(carpeta, nombre), contenido);
  return `ejemplos/${nombre}`;
}

const enDias = (dias: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + dias));
};

async function main() {
  if ((await prisma.usuario.count()) > 0) {
    console.log("La base ya tiene datos; no se carga la semilla.");
    return;
  }
  const hash = await bcrypt.hash(CONTRASENA, 10);

  const sistemas = await prisma.programa.create({ data: { nombre: "Ingeniería de Sistemas", creditosMinimos: 120, promedioMinimo: 3.3 } });
  const industrial = await prisma.programa.create({ data: { nombre: "Ingeniería Industrial", creditosMinimos: 125, promedioMinimo: 3.3 } });
  await prisma.programa.create({ data: { nombre: "Ingeniería Electrónica", creditosMinimos: 130, promedioMinimo: 3.2 } });

  await prisma.usuario.create({
    data: { correo: "coordinacion@unipamplona.edu.co", nombre: "Coordinación de Prácticas", rol: "COORDINADOR", contrasenaHash: hash, coordinador: { create: {} } },
  });

  const cv = pdfEjemplo("hoja-vida-ejemplo.pdf");
  await prisma.usuario.create({
    data: {
      correo: "estudiante@unipamplona.edu.co",
      nombre: "Laura Gómez Rincón",
      rol: "ESTUDIANTE",
      contrasenaHash: hash,
      estudiante: { create: { codigo: "1094000001", programaId: sistemas.id, semestre: 9, creditos: 140, promedio: 3.9, telefono: "3001234567", hojaVidaRuta: cv } },
    },
  });
  await prisma.usuario.create({
    data: {
      correo: "estudiante2@unipamplona.edu.co",
      nombre: "Andrés Pabón Duarte",
      rol: "ESTUDIANTE",
      contrasenaHash: hash,
      estudiante: { create: { codigo: "1094000002", programaId: sistemas.id, semestre: 7, creditos: 98, promedio: 3.5 } },
    },
  });

  const aprobada = await prisma.empresa.create({
    data: {
      nit: "900123456-7",
      razonSocial: "Soluciones Andinas S.A.S.",
      sector: "PRIVADO",
      direccion: "Calle 10 # 5-20, Cúcuta",
      telefono: "6075551234",
      estado: "APROBADA",
      usuarios: {
        create: {
          cargo: "Jefe de Talento Humano",
          esTutor: true,
          usuario: { create: { correo: "empresa@solucionesandinas.co", nombre: "Carlos Mendoza", rol: "EMPRESA", contrasenaHash: hash, aceptaPolitica: new Date() } },
        },
      },
      convenios: { create: { numero: "CONV-2026-014", fechaInicio: enDias(-200), fechaFin: enDias(25), soporteRuta: pdfEjemplo("convenio-ejemplo.pdf") } },
    },
  });

  await prisma.empresa.create({
    data: {
      nit: "901555888-1",
      razonSocial: "Agroindustrias del Norte Ltda.",
      sector: "PRIVADO",
      direccion: "Km 3 vía Pamplona - Cúcuta",
      telefono: "6075680000",
      usuarios: {
        create: {
          cargo: "Gerente",
          usuario: { create: { correo: "empresa2@agronorte.co", nombre: "Diana Suárez", rol: "EMPRESA", contrasenaHash: hash, aceptaPolitica: new Date() } },
        },
      },
    },
  });

  await prisma.oferta.create({
    data: {
      empresaId: aprobada.id,
      titulo: "Practicante de desarrollo web",
      descripcion: "Apoyo en el desarrollo y mantenimiento de aplicaciones web internas con React y Node.js.",
      perfil: "Estudiante de últimos semestres con bases de JavaScript y bases de datos relacionales.",
      modalidad: "HIBRIDA",
      ciudad: "Cúcuta",
      cupos: 2,
      fechaLimite: enDias(20),
      programas: { connect: [{ id: sistemas.id }] },
    },
  });
  await prisma.oferta.create({
    data: {
      empresaId: aprobada.id,
      titulo: "Practicante de mejora de procesos",
      descripcion: "Levantamiento y documentación de procesos administrativos y propuesta de indicadores de gestión.",
      perfil: "Estudiante con manejo de Excel y conocimientos de gestión de procesos.",
      modalidad: "PRESENCIAL",
      ciudad: "Cúcuta",
      cupos: 1,
      fechaLimite: enDias(15),
      programas: { connect: [{ id: industrial.id }, { id: sistemas.id }] },
    },
  });

  console.log(`Semilla cargada. Contraseña de todas las cuentas: ${CONTRASENA}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
