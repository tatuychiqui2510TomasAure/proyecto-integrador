// Datos de demostración para la sustentación: estudiantes en cada etapa del flujo, varias
// empresas y documentos PDF legibles. Se ejecuta con `npm run db:demo` después de la semilla.
// No borra nada: si ya se cargó (existe estudiante3@...) solo repara los PDF de ejemplo.
// Contraseña de todas las cuentas: Practicas2026
import { PrismaClient, type EstadoPostulacion, type TipoDocumento } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import "dotenv/config";

const prisma = new PrismaClient();
const raiz = path.resolve(process.env.UPLOADS_DIR ?? "uploads");
const DIA = 86_400_000;
const hace = (dias: number, horas = 0) => new Date(Date.now() - dias * DIA + horas * 3_600_000);
const fechaUTC = (dias: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + dias));
};

/** Escribe un PDF legible de una página con un título y unos párrafos. */
function escribirPdf(relativa: string, titulo: string, parrafos: string[]) {
  const destino = path.join(raiz, relativa);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  return new Promise<string>((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 72 });
    const salida = fs.createWriteStream(destino);
    doc.pipe(salida);
    doc.fillColor("#1f5fa8").font("Helvetica-Bold").fontSize(9).text("DOCUMENTO DE DEMOSTRACIÓN · Plataforma de Prácticas Profesionales");
    doc.moveDown(1.5).fillColor("#000").fontSize(18).text(titulo);
    doc.moveDown().font("Helvetica").fontSize(11);
    for (const p of parrafos) doc.text(p, { align: "justify", lineGap: 3 }).moveDown(0.8);
    doc.end();
    salida.on("finish", () => resolve(relativa));
    salida.on("error", reject);
  });
}

const NOMBRE_DOC: Record<TipoDocumento, string> = { PLAN_TRABAJO: "Plan de trabajo", INFORME_AVANCE: "Informe de avance", INFORME_FINAL: "Informe final" };

function contenido(tipo: TipoDocumento, estudiante: string, cargo: string, n = 1) {
  const titulo = tipo === "INFORME_AVANCE" ? `${NOMBRE_DOC[tipo]} ${n}` : NOMBRE_DOC[tipo];
  const textos: Record<TipoDocumento, string[]> = {
    PLAN_TRABAJO: [
      `Estudiante: ${estudiante}. Cargo: ${cargo}.`,
      "Objetivo general: apoyar al área asignada en las actividades definidas con el tutor de la empresa, aplicando las competencias del programa académico.",
      "Actividades: 1) inducción y reconocimiento de procesos; 2) desarrollo de las tareas asignadas; 3) documentación de resultados; 4) presentación de informes de avance y final.",
      "Cronograma: 16 semanas, con informes de avance en las semanas 6 y 12 y el informe final en la semana 16.",
    ],
    INFORME_AVANCE: [
      `Estudiante: ${estudiante}. Cargo: ${cargo}.`,
      "Actividades realizadas en el periodo: se cumplieron las tareas previstas en el plan de trabajo para estas semanas, con acompañamiento del tutor de la empresa.",
      "Dificultades: ajustes de horario en la primera semana, resueltos con el tutor.",
      "Próximas actividades: continuar con las tareas del plan y preparar el siguiente informe.",
    ],
    INFORME_FINAL: [
      `Estudiante: ${estudiante}. Cargo: ${cargo}.`,
      "Resultados: se completaron las actividades del plan de trabajo y se entregaron los productos acordados con la empresa.",
      "Aprendizajes: aplicación práctica de los conocimientos del programa, trabajo en equipo y comunicación con usuarios reales.",
      "Conclusión: la práctica cumplió sus objetivos académicos y aportó a los procesos de la empresa.",
    ],
  };
  return { titulo, parrafos: textos[tipo] };
}

/** Reemplaza los PDF de prueba que no se pueden abrir (archivos de pocos bytes) por PDF legibles. */
async function repararPdfs() {
  const documentos = await prisma.documento.findMany({
    include: { practica: { include: { postulacion: { include: { estudiante: { include: { usuario: true } }, oferta: true } } } } },
    orderBy: { subidoEn: "asc" },
  });
  let reparados = 0;
  const numero = new Map<number, number>();
  for (const d of documentos) {
    const n = d.tipo === "INFORME_AVANCE" ? (numero.get(d.practicaId) ?? 0) + 1 : 1;
    if (d.tipo === "INFORME_AVANCE" && d.estado === "APROBADO") numero.set(d.practicaId, n);
    const absoluta = path.join(raiz, d.archivoRuta);
    if (fs.existsSync(absoluta) && fs.statSync(absoluta).size > 500) continue;
    const { titulo, parrafos } = contenido(d.tipo, d.practica.postulacion.estudiante.usuario.nombre, d.practica.postulacion.oferta.titulo, n);
    await escribirPdf(d.archivoRuta, titulo, parrafos);
    reparados++;
  }
  for (const nombre of ["hoja-vida-ejemplo.pdf", "convenio-ejemplo.pdf"]) {
    const relativa = `ejemplos/${nombre}`;
    const absoluta = path.join(raiz, relativa);
    if (fs.existsSync(absoluta) && fs.statSync(absoluta).size > 500) continue;
    await escribirPdf(relativa, nombre.startsWith("hoja") ? "Hoja de vida" : "Convenio de prácticas", [
      nombre.startsWith("hoja")
        ? "Perfil: estudiante de último año con interés en el desarrollo de software y la gestión de procesos. Formación, experiencia y referencias de ejemplo."
        : "Convenio marco de cooperación entre la Universidad de Pamplona y la empresa para el desarrollo de prácticas profesionales de sus estudiantes.",
    ]);
    reparados++;
  }
  return reparados;
}

async function main() {
  const reparados = await repararPdfs();
  console.log(`PDF de ejemplo reparados: ${reparados}`);

  // El convenio de la semilla vencía 25 días después de cargarla: se renueva para la demostración.
  await prisma.convenio.updateMany({ where: { numero: "CONV-2026-014" }, data: { fechaFin: fechaUTC(240), avisoEnviado: null } });

  if (await prisma.usuario.findUnique({ where: { correo: "estudiante3@unipamplona.edu.co" } })) {
    console.log("Los datos de demostración ya estaban cargados.");
    return;
  }
  const hash = await bcrypt.hash("Practicas2026", 10);
  const coordinador = await prisma.usuario.findFirstOrThrow({ where: { rol: "COORDINADOR" } });
  const programa = async (nombre: string) => prisma.programa.findUniqueOrThrow({ where: { nombre } });
  const [sistemas, industrial, electronica] = await Promise.all([programa("Ingeniería de Sistemas"), programa("Ingeniería Industrial"), programa("Ingeniería Electrónica")]);
  const cv = "ejemplos/hoja-vida-ejemplo.pdf";

  // ---- Empresas -------------------------------------------------------------------
  const andinas = await prisma.empresa.findUniqueOrThrow({ where: { nit: "900123456-7" }, include: { usuarios: true } });
  const tutorAndinas = andinas.usuarios[0].usuarioId;
  const nuevaEmpresa = async (nit: string, razonSocial: string, correo: string, contacto: string, convenio: string) => {
    const e = await prisma.empresa.create({
      data: {
        nit,
        razonSocial,
        sector: "PRIVADO",
        direccion: "Pamplona, Norte de Santander",
        telefono: "6075680000",
        estado: "APROBADA",
        usuarios: { create: { cargo: "Tutor de prácticas", esTutor: true, usuario: { create: { correo, nombre: contacto, rol: "EMPRESA", contrasenaHash: hash, aceptaPolitica: hace(120) } } } },
        convenios: { create: { numero: convenio, fechaInicio: fechaUTC(-150), fechaFin: fechaUTC(400), soporteRuta: "ejemplos/convenio-ejemplo.pdf" } },
      },
      include: { usuarios: true },
    });
    return { id: e.id, tutor: e.usuarios[0].usuarioId };
  };
  const energia = await nuevaEmpresa("900777111-3", "Energía del Oriente S.A. E.S.P.", "empresa3@energiadeloriente.co", "Paola Jaimes", "CONV-2026-021");
  const constructora = await nuevaEmpresa("901222333-9", "Constructora Los Andes S.A.S.", "empresa4@constructoralosandes.co", "Ricardo Peña", "CONV-2026-027");

  // ---- Ofertas --------------------------------------------------------------------
  const oferta = (empresaId: number, titulo: string, programas: number[], cupos: number, extra: { descripcion: string; perfil: string; modalidad: "PRESENCIAL" | "REMOTA" | "HIBRIDA"; creada: number }) =>
    prisma.oferta.create({
      data: {
        empresaId,
        titulo,
        descripcion: extra.descripcion,
        perfil: extra.perfil,
        modalidad: extra.modalidad,
        ciudad: "Pamplona",
        cupos,
        fechaLimite: fechaUTC(25),
        creadoEn: hace(extra.creada),
        programas: { connect: programas.map((id) => ({ id })) },
      },
    });
  const desarrolloWeb = await prisma.oferta.findFirstOrThrow({ where: { empresaId: andinas.id, titulo: "Practicante de desarrollo web" } });
  const soporte = await oferta(andinas.id, "Practicante de soporte de TI", [sistemas.id, electronica.id], 2, {
    descripcion: "Soporte a usuarios internos, mantenimiento de equipos y documentación de incidentes en la mesa de ayuda.",
    perfil: "Estudiante con conocimientos de redes, sistemas operativos y buena atención al usuario.",
    modalidad: "PRESENCIAL",
    creada: 20,
  });
  const redes = await oferta(energia.id, "Practicante de redes eléctricas inteligentes", [electronica.id], 2, {
    descripcion: "Apoyo en la supervisión de medidores inteligentes y análisis de datos de consumo.",
    perfil: "Estudiante de Electrónica con bases de instrumentación y análisis de datos.",
    modalidad: "HIBRIDA",
    creada: 140,
  });
  const datos = await oferta(energia.id, "Practicante de analítica de datos", [sistemas.id, industrial.id], 1, {
    descripcion: "Construcción de tableros de seguimiento de indicadores operativos.",
    perfil: "Estudiante con manejo de SQL, Excel y herramientas de visualización.",
    modalidad: "REMOTA",
    creada: 150,
  });
  const obras = await oferta(constructora.id, "Practicante de planeación de obras", [industrial.id], 2, {
    descripcion: "Programación de obra, control de avance y gestión de compras de materiales.",
    perfil: "Estudiante de Industrial con manejo de Excel y nociones de gestión de proyectos.",
    modalidad: "PRESENCIAL",
    creada: 45,
  });

  // ---- Estudiantes y su recorrido -------------------------------------------------
  type Paso = { a: EstadoPostulacion; dias: number; por: number; causa?: string };
  interface Caso {
    correo: string;
    nombre: string;
    codigo: string;
    programaId: number;
    creditos: number;
    promedio: number;
    ofertaId: number;
    postulado: number; // días atrás
    pasos: Paso[];
    documentos?: { tipo: TipoDocumento; dias: number; estado: "EN_REVISION" | "APROBADO" | "DEVUELTO"; observaciones?: string }[];
    evaluaciones?: { tipo: "EMPRESA" | "COORDINACION"; dias: number; por: number; criterios: Record<string, number>; fortalezas?: string; aspectosMejorar?: string }[];
    entrevista?: number; // días desde hoy (negativo = pasada)
  }
  const C = coordinador.id;
  const casos: Caso[] = [
    {
      // En ejecución con plan aprobado: puede cargar informes de avance.
      correo: "estudiante3@unipamplona.edu.co", nombre: "Valentina Ortiz Carrillo", codigo: "1094000003", programaId: sistemas.id, creditos: 150, promedio: 4.1,
      ofertaId: desarrolloWeb.id, postulado: 35, entrevista: -30,
      pasos: [{ a: "EN_REVISION", dias: 33, por: C }, { a: "PRESELECCIONADO", dias: 31, por: tutorAndinas }, { a: "ACEPTADO", dias: 28, por: tutorAndinas }, { a: "EN_EJECUCION", dias: 24, por: C }],
      documentos: [{ tipo: "PLAN_TRABAJO", dias: 26, estado: "APROBADO" }],
    },
    {
      // Aceptado: debe cargar el plan de trabajo para que coordinación autorice el inicio.
      correo: "estudiante4@unipamplona.edu.co", nombre: "Camilo Rojas Duarte", codigo: "1094000004", programaId: industrial.id, creditos: 132, promedio: 3.7,
      ofertaId: obras.id, postulado: 12, entrevista: -6,
      pasos: [{ a: "EN_REVISION", dias: 10, por: C }, { a: "PRESELECCIONADO", dias: 8, por: constructora.tutor }, { a: "ACEPTADO", dias: 3, por: constructora.tutor }],
    },
    {
      // En evaluación: la empresa ya evaluó; falta la evaluación académica de coordinación.
      correo: "estudiante5@unipamplona.edu.co", nombre: "Sofía Villamizar León", codigo: "1094000005", programaId: electronica.id, creditos: 160, promedio: 4.3,
      ofertaId: redes.id, postulado: 130, entrevista: -124,
      pasos: [{ a: "EN_REVISION", dias: 128, por: C }, { a: "PRESELECCIONADO", dias: 126, por: energia.tutor }, { a: "ACEPTADO", dias: 122, por: energia.tutor }, { a: "EN_EJECUCION", dias: 118, por: C }, { a: "EN_EVALUACION", dias: 6, por: C }],
      documentos: [
        { tipo: "PLAN_TRABAJO", dias: 120, estado: "APROBADO" },
        { tipo: "INFORME_AVANCE", dias: 80, estado: "APROBADO" },
        { tipo: "INFORME_AVANCE", dias: 40, estado: "APROBADO" },
        { tipo: "INFORME_FINAL", dias: 9, estado: "APROBADO" },
      ],
      evaluaciones: [{ tipo: "EMPRESA", dias: 3, por: energia.tutor, criterios: { conocimientos: 4.5, calidad: 4.6, responsabilidad: 4.8, comunicacion: 4.2, iniciativa: 4.4 }, fortalezas: "Rigor técnico y puntualidad.", aspectosMejorar: "Participar más en las reuniones de equipo." }],
    },
    {
      // Finalizada con paz y salvo (periodo actual).
      correo: "estudiante6@unipamplona.edu.co", nombre: "Daniel Suárez Mora", codigo: "1094000006", programaId: sistemas.id, creditos: 155, promedio: 3.8,
      ofertaId: datos.id, postulado: 140, entrevista: -133,
      pasos: [{ a: "EN_REVISION", dias: 137, por: C }, { a: "PRESELECCIONADO", dias: 135, por: energia.tutor }, { a: "ACEPTADO", dias: 132, por: energia.tutor }, { a: "EN_EJECUCION", dias: 128, por: C }, { a: "EN_EVALUACION", dias: 20, por: C }, { a: "FINALIZADA", dias: 10, por: C }],
      documentos: [
        { tipo: "PLAN_TRABAJO", dias: 130, estado: "APROBADO" },
        { tipo: "INFORME_AVANCE", dias: 90, estado: "DEVUELTO", observaciones: "Falta el registro de horas por actividad." },
        { tipo: "INFORME_AVANCE", dias: 88, estado: "APROBADO" },
        { tipo: "INFORME_AVANCE", dias: 50, estado: "APROBADO" },
        { tipo: "INFORME_FINAL", dias: 22, estado: "APROBADO" },
      ],
      evaluaciones: [
        { tipo: "EMPRESA", dias: 14, por: energia.tutor, criterios: { conocimientos: 4.0, calidad: 3.8, responsabilidad: 4.2, comunicacion: 3.6, iniciativa: 3.9 }, fortalezas: "Buen manejo de SQL." },
        { tipo: "COORDINACION", dias: 11, por: C, criterios: { plan: 4.0, seguimiento: 3.6, informeFinal: 4.0, aporte: 4.0 } },
      ],
    },
    {
      // Postulado: coordinación debe verificar requisitos.
      correo: "estudiante7@unipamplona.edu.co", nombre: "Julián Contreras Peña", codigo: "1094000007", programaId: sistemas.id, creditos: 128, promedio: 3.6,
      ofertaId: soporte.id, postulado: 1, pasos: [],
    },
    {
      // En revisión: la empresa debe preseleccionar o rechazar.
      correo: "estudiante8@unipamplona.edu.co", nombre: "Mariana Peña Gélvez", codigo: "1094000008", programaId: electronica.id, creditos: 140, promedio: 4.0,
      ofertaId: soporte.id, postulado: 6, pasos: [{ a: "EN_REVISION", dias: 4, por: C }],
    },
    {
      // Rechazada por la empresa con causa.
      correo: "estudiante9@unipamplona.edu.co", nombre: "Andrea Castro Ríos", codigo: "1094000009", programaId: industrial.id, creditos: 130, promedio: 3.5,
      ofertaId: obras.id, postulado: 15, entrevista: -9,
      pasos: [{ a: "EN_REVISION", dias: 13, por: C }, { a: "PRESELECCIONADO", dias: 11, por: constructora.tutor }, { a: "CERRADA", dias: 3, por: constructora.tutor, causa: "No continuó en el proceso: se eligió otro perfil para el único cupo de esta convocatoria." }],
    },
  ];

  for (const c of casos) {
    const u = await prisma.usuario.create({
      data: {
        correo: c.correo,
        nombre: c.nombre,
        rol: "ESTUDIANTE",
        contrasenaHash: hash,
        creadoEn: hace(c.postulado + 10),
        estudiante: { create: { codigo: c.codigo, programaId: c.programaId, semestre: 9, creditos: c.creditos, promedio: c.promedio, telefono: "3105550000", hojaVidaRuta: cv } },
      },
    });
    const estado = c.pasos.at(-1)?.a ?? "POSTULADO";
    const ultimaCausa = c.pasos.find((p) => p.a === "CERRADA")?.causa;
    const p = await prisma.postulacion.create({
      data: {
        estudianteId: u.id,
        ofertaId: c.ofertaId,
        fecha: hace(c.postulado),
        estado,
        causaCierre: ultimaCausa,
        hojaVidaRuta: cv,
        fechaEntrevista: c.entrevista === undefined ? null : hace(-c.entrevista, 10),
      },
    });
    let anterior: EstadoPostulacion = "POSTULADO";
    await prisma.historialEstado.create({ data: { postulacionId: p.id, nuevo: "POSTULADO", usuarioId: u.id, fechaHora: hace(c.postulado) } });
    for (const paso of c.pasos) {
      await prisma.historialEstado.create({ data: { postulacionId: p.id, anterior, nuevo: paso.a, usuarioId: paso.por, causa: paso.causa, fechaHora: hace(paso.dias, 3) } });
      anterior = paso.a;
    }
    if (!["ACEPTADO", "EN_EJECUCION", "EN_EVALUACION", "FINALIZADA"].includes(estado)) continue;

    const oferta = await prisma.oferta.findUniqueOrThrow({ where: { id: c.ofertaId } });
    const inicio = c.pasos.find((x) => x.a === "EN_EJECUCION");
    const fin = c.pasos.find((x) => x.a === "EN_EVALUACION");
    const practica = await prisma.practica.create({
      data: { postulacionId: p.id, fechaInicio: inicio ? hace(inicio.dias, 3) : null, fechaFin: fin ? hace(fin.dias, 3) : null },
    });
    let avance = 0;
    for (const d of c.documentos ?? []) {
      if (d.tipo === "INFORME_AVANCE") avance += d.estado === "APROBADO" ? 1 : 0;
      const n = d.tipo === "INFORME_AVANCE" ? avance + (d.estado === "APROBADO" ? 0 : 1) : 1;
      const { titulo, parrafos } = contenido(d.tipo, c.nombre, oferta.titulo, n);
      const archivoRuta = await escribirPdf(`documentos/${randomUUID()}.pdf`, titulo, parrafos);
      await prisma.documento.create({
        data: {
          practicaId: practica.id,
          tipo: d.tipo,
          archivoRuta,
          estado: d.estado,
          observaciones: d.observaciones,
          subidoEn: hace(d.dias),
          revisadoEn: d.estado === "EN_REVISION" ? null : hace(d.dias - 1),
          revisadoPorId: d.estado === "EN_REVISION" ? null : C,
        },
      });
    }
    const notas: Record<string, number> = {};
    for (const e of c.evaluaciones ?? []) {
      const valores = Object.values(e.criterios);
      const nota = Math.round((valores.reduce((s, v) => s + v, 0) / valores.length) * 100) / 100;
      notas[e.tipo] = nota;
      await prisma.evaluacion.create({
        data: { practicaId: practica.id, tipo: e.tipo, evaluadorId: e.por, criterios: e.criterios, nota, fortalezas: e.fortalezas, aspectosMejorar: e.aspectosMejorar, creadoEn: hace(e.dias) },
      });
    }
    if (estado === "FINALIZADA") {
      const notaFinal = Math.round((notas.EMPRESA * 0.5 + notas.COORDINACION * 0.5) * 100) / 100;
      const cierre = c.pasos.find((x) => x.a === "FINALIZADA")!;
      await prisma.practica.update({
        where: { id: practica.id },
        data: { notaFinal, pazYSalvoCodigo: notaFinal >= 3 ? randomUUID() : null, pazYSalvoEn: notaFinal >= 3 ? hace(cierre.dias, 3) : null },
      });
    }
  }

  // RN-04: la oferta de desarrollo web llenó sus dos cupos (Laura y Valentina).
  await prisma.oferta.update({ where: { id: desarrolloWeb.id }, data: { estado: "CERRADA" } });
  await prisma.bitacora.create({ data: { usuarioId: C, accion: "CARGA_DATOS_DEMO", entidad: "Sistema", detalle: { estudiantes: casos.length } } });
  console.log(`Datos de demostración cargados: ${casos.length} estudiantes, 2 empresas y 4 ofertas nuevas.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
