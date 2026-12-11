import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { subirPdf } from "../../lib/archivos";
import { registrarBitacora } from "../../lib/bitacora";
import { conflicto, invalido, noEncontrado, prohibido, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar, autorizar, type UsuarioSesion } from "../../middlewares/autenticacion";
import { tieneConvenioVigente } from "../convenios/convenios.servicio";
import { accionesDisponibles } from "../postulaciones/estados";
import { postularse } from "../postulaciones/postulaciones.servicio";
import { cerrarOfertasVencidas, cuposOcupados } from "./ofertas.servicio";

// HU-08 / HU-09 / RF-09 / RF-10: publicación y consulta de ofertas de práctica.
export const ofertasRutas = Router();
ofertasRutas.use(autenticar);

const esquema = z.object({
  titulo: z.string().trim().min(5).max(120),
  descripcion: z.string().trim().min(20),
  perfil: z.string().trim().min(10),
  modalidad: z.enum(["PRESENCIAL", "REMOTA", "HIBRIDA"]),
  ciudad: z.string().trim().min(2),
  cupos: z.coerce.number().int().min(1).max(50),
  fechaLimite: z.coerce.date({ error: "Fecha no válida" }),
  programaIds: z.array(z.coerce.number().int().positive()).min(1, "Seleccione al menos un programa"),
});

const incluir = {
  empresa: { select: { id: true, razonSocial: true, sector: true } },
  programas: { select: { id: true, nombre: true } },
  _count: { select: { postulaciones: true } },
} satisfies Prisma.OfertaInclude;

async function conCupos<T extends { id: number; cupos: number }>(o: T) {
  const ocupados = await cuposOcupados(o.id);
  return { ...o, cuposDisponibles: Math.max(o.cupos - ocupados, 0) };
}

async function ofertaPropia(id: number, usuario: UsuarioSesion) {
  const oferta = await prisma.oferta.findUnique({ where: { id } });
  if (!oferta) throw noEncontrado("Oferta");
  if (usuario.rol === "EMPRESA" && oferta.empresaId !== usuario.empresaId) throw prohibido();
  return oferta;
}

/**
 * Estudiante: solo ofertas abiertas, con filtros por programa, modalidad y texto.
 * Empresa: sus ofertas, abiertas o cerradas. Coordinación: todas.
 */
ofertasRutas.get(
  "/",
  ruta(async (req, res) => {
    await cerrarOfertasVencidas();
    const f = validar(
      z.object({
        programaId: z.coerce.number().int().positive().optional(),
        modalidad: z.enum(["PRESENCIAL", "REMOTA", "HIBRIDA"]).optional(),
        estado: z.enum(["ABIERTA", "CERRADA"]).optional(),
        empresaId: z.coerce.number().int().positive().optional(),
        q: z.string().trim().optional(),
      }),
      req.query,
    );
    const u = req.usuario!;
    const where: Prisma.OfertaWhereInput = {
      modalidad: f.modalidad,
      programas: f.programaId ? { some: { id: f.programaId } } : undefined,
      OR: f.q
        ? [
            { titulo: { contains: f.q, mode: "insensitive" } },
            { descripcion: { contains: f.q, mode: "insensitive" } },
            { empresa: { razonSocial: { contains: f.q, mode: "insensitive" } } },
          ]
        : undefined,
    };
    if (u.rol === "ESTUDIANTE") where.estado = "ABIERTA";
    else where.estado = f.estado;
    if (u.rol === "EMPRESA") where.empresaId = u.empresaId;
    else if (u.rol === "COORDINADOR") where.empresaId = f.empresaId;

    const ofertas = await prisma.oferta.findMany({ where, include: incluir, orderBy: { fechaLimite: "asc" } });
    let resultado = await Promise.all(ofertas.map(conCupos));

    if (u.rol === "ESTUDIANTE") {
      const mias = await prisma.postulacion.findMany({ where: { estudianteId: u.id }, select: { ofertaId: true } });
      const ids = new Set(mias.map((m) => m.ofertaId));
      resultado = resultado.map((o) => ({ ...o, yaPostulado: ids.has(o.id) }));
    }
    res.json(resultado);
  }),
);

ofertasRutas.get(
  "/:id",
  ruta(async (req, res) => {
    await cerrarOfertasVencidas();
    const oferta = await prisma.oferta.findUnique({ where: { id: idParam(req.params.id) }, include: incluir });
    if (!oferta) throw noEncontrado("Oferta");
    const u = req.usuario!;
    if (u.rol === "EMPRESA" && oferta.empresaId !== u.empresaId) throw prohibido();
    if (u.rol === "ESTUDIANTE" && oferta.estado !== "ABIERTA") throw noEncontrado("Oferta");
    res.json(await conCupos(oferta));
  }),
);

ofertasRutas.post(
  "/",
  autorizar("EMPRESA"),
  ruta(async (req, res) => {
    const { programaIds, ...datos } = validar(esquema, req.body);
    const empresaId = req.usuario!.empresaId!;
    const empresa = await prisma.empresa.findUniqueOrThrow({ where: { id: empresaId } });

    // RN-03: empresa aprobada y con convenio vigente.
    if (empresa.estado !== "APROBADA") throw conflicto("Su empresa aún no ha sido aprobada por coordinación");
    if (!(await tieneConvenioVigente(empresaId))) throw conflicto("Su empresa no tiene un convenio vigente con la universidad");
    if (datos.fechaLimite <= new Date()) throw invalido("La fecha límite debe ser futura");

    const oferta = await prisma.oferta.create({
      data: { ...datos, empresaId, programas: { connect: programaIds.map((id) => ({ id })) } },
      include: incluir,
    });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "PUBLICA_OFERTA", entidad: "Oferta", entidadId: oferta.id });
    res.status(201).json(await conCupos(oferta));
  }),
);

ofertasRutas.patch(
  "/:id",
  autorizar("EMPRESA"),
  ruta(async (req, res) => {
    const actual = await ofertaPropia(idParam(req.params.id), req.usuario!);
    if (actual.estado !== "ABIERTA") throw conflicto("Solo se editan ofertas abiertas");
    const { programaIds, ...datos } = validar(esquema.partial(), req.body);
    if (datos.fechaLimite && datos.fechaLimite <= new Date()) throw invalido("La fecha límite debe ser futura");
    if (datos.cupos !== undefined && datos.cupos < (await cuposOcupados(actual.id))) {
      throw conflicto("Los cupos no pueden ser menos que los estudiantes ya aceptados");
    }
    const oferta = await prisma.oferta.update({
      where: { id: actual.id },
      data: { ...datos, programas: programaIds ? { set: programaIds.map((id) => ({ id })) } : undefined },
      include: incluir,
    });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "EDITA_OFERTA", entidad: "Oferta", entidadId: oferta.id });
    res.json(await conCupos(oferta));
  }),
);

ofertasRutas.patch(
  "/:id/cerrar",
  autorizar("EMPRESA", "COORDINADOR"),
  ruta(async (req, res) => {
    const actual = await ofertaPropia(idParam(req.params.id), req.usuario!);
    if (actual.estado === "CERRADA") throw conflicto("La oferta ya está cerrada");
    const oferta = await prisma.oferta.update({ where: { id: actual.id }, data: { estado: "CERRADA" }, include: incluir });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "CIERRA_OFERTA", entidad: "Oferta", entidadId: oferta.id });
    res.json(await conCupos(oferta));
  }),
);

/** HU-10 / RF-11: postulación con hoja de vida (opcional: si no la adjunta se usa la del perfil) y soporte. */
ofertasRutas.post(
  "/:id/postulaciones",
  autorizar("ESTUDIANTE"),
  subirPdf.fields([
    { name: "hojaVida", maxCount: 1 },
    { name: "soporte", maxCount: 1 },
  ]),
  ruta(async (req, res) => {
    const archivos = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const postulacion = await postularse(req.usuario!.id, idParam(req.params.id), {
      hojaVida: archivos.hojaVida?.[0],
      soporte: archivos.soporte?.[0],
    });
    res.status(201).json(postulacion);
  }),
);

/** HU-12: postulantes de una oferta, para la empresa dueña y para coordinación. */
ofertasRutas.get(
  "/:id/postulaciones",
  autorizar("EMPRESA", "COORDINADOR"),
  ruta(async (req, res) => {
    const oferta = await ofertaPropia(idParam(req.params.id), req.usuario!);
    const postulaciones = await prisma.postulacion.findMany({
      where: { ofertaId: oferta.id },
      include: {
        estudiante: {
          select: {
            usuarioId: true,
            codigo: true,
            semestre: true,
            creditos: true,
            promedio: true,
            programa: { select: { nombre: true } },
            usuario: { select: { nombre: true, correo: true } },
          },
        },
      },
      orderBy: { fecha: "asc" },
    });
    res.json(postulaciones.map((p) => ({ ...p, acciones: accionesDisponibles(p.estado, req.usuario!.rol) })));
  }),
);
