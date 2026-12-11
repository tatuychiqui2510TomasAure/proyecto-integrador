import { Router } from "express";
import { z } from "zod";
import { enviarPdf, guardarPdf, subirPdf } from "../../lib/archivos";
import { registrarBitacora } from "../../lib/bitacora";
import { invalido, noEncontrado, prohibido, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { perfilCompleto } from "../auth/auth.servicio";

// HU-04 / RF-04: perfil académico y hoja de vida del estudiante.
export const estudiantesRutas = Router();
estudiantesRutas.use(autenticar);

async function perfil(usuarioId: number) {
  const e = await prisma.estudiante.findUnique({
    where: { usuarioId },
    include: { programa: true, usuario: { select: { nombre: true, correo: true } } },
  });
  if (!e) throw noEncontrado("Estudiante");
  const { hojaVidaRuta, ...resto } = e;
  return { ...resto, tieneHojaVida: Boolean(hojaVidaRuta), perfilCompleto: perfilCompleto(e) };
}

estudiantesRutas.get(
  "/yo",
  autorizar("ESTUDIANTE"),
  ruta(async (req, res) => {
    res.json(await perfil(req.usuario!.id));
  }),
);

// El estudiante actualiza sus datos de contacto; créditos y promedio los registra coordinación.
estudiantesRutas.patch(
  "/yo",
  autorizar("ESTUDIANTE"),
  ruta(async (req, res) => {
    const datos = validar(
      z.object({
        semestre: z.coerce.number().int().min(1).max(12).optional(),
        telefono: z.string().trim().regex(/^[0-9+ ]{7,15}$/, "Teléfono no válido").optional(),
      }),
      req.body,
    );
    await prisma.estudiante.update({ where: { usuarioId: req.usuario!.id }, data: datos });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "ACTUALIZA_PERFIL", entidad: "Estudiante", entidadId: req.usuario!.id });
    res.json(await perfil(req.usuario!.id));
  }),
);

estudiantesRutas.put(
  "/yo/hoja-vida",
  autorizar("ESTUDIANTE"),
  subirPdf.single("archivo"),
  ruta(async (req, res) => {
    if (!req.file) throw invalido("Adjunte la hoja de vida en PDF");
    const ruta = guardarPdf(req.file, "hojas-vida");
    await prisma.estudiante.update({ where: { usuarioId: req.usuario!.id }, data: { hojaVidaRuta: ruta } });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "SUBE_HOJA_VIDA", entidad: "Estudiante", entidadId: req.usuario!.id });
    res.json(await perfil(req.usuario!.id));
  }),
);

// Pueden ver la hoja de vida: el propio estudiante, coordinación y las empresas a cuyas ofertas se postuló.
estudiantesRutas.get(
  "/:id/hoja-vida",
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const u = req.usuario!;
    if (u.rol === "ESTUDIANTE" && u.id !== id) throw prohibido();
    if (u.rol === "EMPRESA") {
      const postulo = await prisma.postulacion.count({ where: { estudianteId: id, oferta: { empresaId: u.empresaId } } });
      if (!postulo) throw prohibido();
    }
    const e = await prisma.estudiante.findUnique({ where: { usuarioId: id } });
    if (!e) throw noEncontrado("Estudiante");
    enviarPdf(res, e.hojaVidaRuta, `hoja-vida-${e.codigo}`);
  }),
);
