import { Router } from "express";
import { z } from "zod";
import { enviarPdf, guardarPdf, subirPdf } from "../../lib/archivos";
import { registrarBitacora } from "../../lib/bitacora";
import { avisar, enlacesPostulacion } from "../../lib/avisos";
import { correosCoordinacion } from "../../lib/correo";
import { conflicto, invalido, noEncontrado, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { verificarAcceso } from "../postulaciones/postulaciones.servicio";

// La práctica nace cuando la empresa acepta al estudiante. Seguimiento (HU-14, RF-15 y RF-16):
// - Plan de trabajo: se carga con la postulación Aceptada; RN-06 lo exige aprobado para iniciar.
// - Informes de avance: se cargan con la práctica En ejecución, uno a la vez.
// - Informe final: se carga En ejecución; aprobado, permite pasar la práctica a evaluación.
// Cada documento queda En revisión hasta que coordinación lo aprueba o lo devuelve con observaciones.
export const practicasRutas = Router();
practicasRutas.use(autenticar);

type Tipo = "PLAN_TRABAJO" | "INFORME_AVANCE" | "INFORME_FINAL";

export const NOMBRE_DOCUMENTO: Record<Tipo, string> = {
  PLAN_TRABAJO: "plan de trabajo",
  INFORME_AVANCE: "informe de avance",
  INFORME_FINAL: "informe final",
};

/** Reglas de carga de cada tipo de documento. Devuelve el motivo si no se permite. */
export function motivoNoPermiteCarga(
  tipo: Tipo,
  estadoPostulacion: string,
  documentos: { tipo: string; estado: string }[],
): string | null {
  const vigentes = documentos.filter((d) => d.estado !== "DEVUELTO");
  if (tipo === "PLAN_TRABAJO") {
    if (estadoPostulacion !== "ACEPTADO") return "El plan de trabajo se carga cuando la postulación está Aceptada";
    if (vigentes.some((d) => d.tipo === tipo)) return "Ya hay un plan de trabajo en revisión o aprobado";
    return null;
  }
  if (estadoPostulacion !== "EN_EJECUCION") return `El ${NOMBRE_DOCUMENTO[tipo]} se carga cuando la práctica está En ejecución`;
  if (vigentes.some((d) => d.tipo === "INFORME_FINAL")) return "Ya hay un informe final en revisión o aprobado";
  if (documentos.some((d) => d.tipo === "INFORME_AVANCE" && d.estado === "EN_REVISION")) {
    return "Espere la revisión del informe de avance anterior antes de cargar otro documento";
  }
  return null;
}

async function practicaConAcceso(id: number, usuario: Express.Request["usuario"]) {
  const practica = await prisma.practica.findUnique({
    where: { id },
    include: { postulacion: { include: { oferta: true } }, documentos: { orderBy: { subidoEn: "desc" } } },
  });
  if (!practica) throw noEncontrado("Práctica");
  verificarAcceso(usuario!, practica.postulacion);
  return practica;
}

practicasRutas.get(
  "/practicas/:id",
  ruta(async (req, res) => {
    res.json(await practicaConAcceso(idParam(req.params.id), req.usuario));
  }),
);

practicasRutas.post(
  "/practicas/:id/documentos",
  autorizar("ESTUDIANTE"),
  subirPdf.single("archivo"),
  ruta(async (req, res) => {
    const practica = await practicaConAcceso(idParam(req.params.id), req.usuario);
    const { tipo } = validar(z.object({ tipo: z.enum(["PLAN_TRABAJO", "INFORME_AVANCE", "INFORME_FINAL"]) }), req.body);
    if (!req.file) throw invalido("Adjunte el documento en PDF");
    const motivo = motivoNoPermiteCarga(tipo, practica.postulacion.estado, practica.documentos);
    if (motivo) throw conflicto(motivo);

    const documento = await prisma.documento.create({
      data: { practicaId: practica.id, tipo, archivoRuta: guardarPdf(req.file, "documentos") },
    });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "SUBE_DOCUMENTO", entidad: "Documento", entidadId: documento.id, detalle: { tipo } });
    const nombre = NOMBRE_DOCUMENTO[tipo];
    await avisar(await correosCoordinacion(), {
      asunto: `${nombre[0].toUpperCase()}${nombre.slice(1)} para revisar`,
      texto: `${req.usuario!.nombre} cargó un ${nombre} en su práctica (oferta "${practica.postulacion.oferta.titulo}"). Revíselo en el panel de postulaciones.`,
      enlaces: enlacesPostulacion(practica.postulacionId),
    });
    res.status(201).json(documento);
  }),
);

/** RF-16: coordinación aprueba o devuelve con observaciones cualquier documento de seguimiento. */
practicasRutas.patch(
  "/documentos/:id",
  autorizar("COORDINADOR"),
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const datos = validar(
      z.object({ estado: z.enum(["APROBADO", "DEVUELTO"]), observaciones: z.string().trim().min(5).optional() }),
      req.body,
    );
    if (datos.estado === "DEVUELTO" && !datos.observaciones) throw invalido("Indique las observaciones para devolver el documento");
    const actual = await prisma.documento.findUnique({
      where: { id },
      include: { practica: { include: { postulacion: { include: { estudiante: { include: { usuario: true } } } } } } },
    });
    if (!actual) throw noEncontrado("Documento");
    if (actual.estado !== "EN_REVISION") throw conflicto("El documento ya fue revisado");

    const documento = await prisma.documento.update({ where: { id }, data: { ...datos, revisadoEn: new Date(), revisadoPorId: req.usuario!.id } });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: `DOCUMENTO_${datos.estado}`, entidad: "Documento", entidadId: id });
    const estudiante = actual.practica.postulacion.estudiante.usuario;
    const nombre = NOMBRE_DOCUMENTO[actual.tipo];
    await avisar(estudiante.correo, {
      asunto: `Su ${nombre} fue ${datos.estado === "APROBADO" ? "aprobado" : "devuelto"}`,
      texto:
        datos.estado === "DEVUELTO"
          ? `Coordinación devolvió su ${nombre}. Corríjalo y cárguelo de nuevo.\nObservaciones: ${datos.observaciones}`
          : `Coordinación aprobó su ${nombre}.${datos.observaciones ? `\nObservaciones: ${datos.observaciones}` : ""}`,
    });
    res.json(documento);
  }),
);

practicasRutas.get(
  "/documentos/:id/archivo",
  ruta(async (req, res) => {
    const documento = await prisma.documento.findUnique({ where: { id: idParam(req.params.id) } });
    if (!documento) throw noEncontrado("Documento");
    await practicaConAcceso(documento.practicaId, req.usuario);
    enviarPdf(res, documento.archivoRuta, `${documento.tipo.toLowerCase()}-${documento.id}`);
  }),
);
