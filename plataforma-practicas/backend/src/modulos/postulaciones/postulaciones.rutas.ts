import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { enviarPdf } from "../../lib/archivos";
import { noEncontrado, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar } from "../../middlewares/autenticacion";
import { accionesDisponibles, ORDEN_FLUJO, TRANSICIONES } from "./estados";
import { cambiarEstado, NOMBRE_ESTADO, verificarAcceso } from "./postulaciones.servicio";

// HU-11 / HU-12 / HU-13: panel de postulaciones y cambios de estado.
export const postulacionesRutas = Router();
postulacionesRutas.use(autenticar);

const ESTADOS = ["POSTULADO", "EN_REVISION", "PRESELECCIONADO", "ACEPTADO", "EN_EJECUCION", "EN_EVALUACION", "FINALIZADA", "CERRADA"] as const;

const incluir = {
  oferta: { select: { id: true, titulo: true, empresaId: true, modalidad: true, empresa: { select: { razonSocial: true } } } },
  estudiante: {
    select: {
      usuarioId: true,
      codigo: true,
      creditos: true,
      promedio: true,
      semestre: true,
      programa: { select: { nombre: true, creditosMinimos: true, promedioMinimo: true } },
      usuario: { select: { nombre: true, correo: true } },
    },
  },
  practica: {
    include: {
      documentos: { orderBy: { subidoEn: "desc" as const }, include: { revisadoPor: { select: { nombre: true } } } },
      evaluaciones: { include: { evaluador: { select: { nombre: true } } }, orderBy: { creadoEn: "asc" as const } },
    },
  },
} satisfies Prisma.PostulacionInclude;

/** HU-16: el estudiante conoce sus evaluaciones y su nota cuando la práctica finaliza. */
function paraRol<T extends { estado: string; practica: { evaluaciones: unknown[] } | null }>(p: T, rol: string): T {
  if (rol !== "ESTUDIANTE" || p.estado === "FINALIZADA" || !p.practica) return p;
  return { ...p, practica: { ...p.practica, evaluaciones: [] } };
}

/** La tabla de transiciones, para que el frontend y el informe usen la misma fuente. */
postulacionesRutas.get("/estados", (_req, res) => {
  res.json({ orden: ORDEN_FLUJO, nombres: NOMBRE_ESTADO, transiciones: TRANSICIONES });
});

postulacionesRutas.get(
  "/",
  ruta(async (req, res) => {
    const f = validar(
      z.object({ estado: z.enum(ESTADOS).optional(), ofertaId: z.coerce.number().int().positive().optional() }),
      req.query,
    );
    const u = req.usuario!;
    const where: Prisma.PostulacionWhereInput = { estado: f.estado, ofertaId: f.ofertaId };
    if (u.rol === "ESTUDIANTE") where.estudianteId = u.id;
    if (u.rol === "EMPRESA") where.oferta = { empresaId: u.empresaId };

    // El historial resumido permite dibujar hasta dónde llegó una postulación cerrada.
    const lista = await prisma.postulacion.findMany({
      where,
      include: { ...incluir, historial: { select: { nuevo: true }, orderBy: { fechaHora: "asc" } } },
      orderBy: { fecha: "desc" },
    });
    res.json(lista.map((p) => ({ ...paraRol(p, u.rol), acciones: accionesDisponibles(p.estado, u.rol) })));
  }),
);

/** RF-17 (parcial): estado actual e historial de cambios con quién y cuándo. */
postulacionesRutas.get(
  "/:id",
  ruta(async (req, res) => {
    const p = await prisma.postulacion.findUnique({
      where: { id: idParam(req.params.id) },
      include: {
        ...incluir,
        historial: { include: { usuario: { select: { nombre: true, rol: true } } }, orderBy: { fechaHora: "asc" } },
      },
    });
    if (!p) throw noEncontrado("Postulación");
    verificarAcceso(req.usuario!, p);
    res.json({ ...paraRol(p, req.usuario!.rol), acciones: accionesDisponibles(p.estado, req.usuario!.rol) });
  }),
);

postulacionesRutas.patch(
  "/:id/estado",
  ruta(async (req, res) => {
    const datos = validar(
      z.object({
        estado: z.enum(ESTADOS),
        causa: z.string().trim().min(5, "Describa la causa (mínimo 5 caracteres)").optional(),
        fechaEntrevista: z.coerce.date().optional(),
      }),
      req.body,
    );
    const p = await cambiarEstado(idParam(req.params.id), datos.estado, req.usuario!, datos);
    res.json(p);
  }),
);

postulacionesRutas.get(
  "/:id/:archivo(hoja-vida|soporte)",
  ruta(async (req, res) => {
    const p = await prisma.postulacion.findUnique({ where: { id: idParam(req.params.id) }, include: { oferta: true } });
    if (!p) throw noEncontrado("Postulación");
    verificarAcceso(req.usuario!, p);
    const esHoja = req.params.archivo === "hoja-vida";
    enviarPdf(res, esHoja ? p.hojaVidaRuta : p.soporteRuta, `${req.params.archivo}-postulacion-${p.id}`);
  }),
);
