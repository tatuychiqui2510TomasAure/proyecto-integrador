import { Router } from "express";
import { z } from "zod";
import { noEncontrado, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar } from "../../middlewares/autenticacion";

// HU-15: avisos dentro de la plataforma. Cada usuario solo ve y marca los suyos.
export const notificacionesRutas = Router();
notificacionesRutas.use(autenticar);

notificacionesRutas.get(
  "/",
  ruta(async (req, res) => {
    const { limite } = validar(z.object({ limite: z.coerce.number().int().min(1).max(100).default(20) }), req.query);
    const usuarioId = req.usuario!.id;
    const [avisos, noLeidas] = await Promise.all([
      prisma.notificacion.findMany({ where: { usuarioId }, orderBy: { creadoEn: "desc" }, take: limite }),
      prisma.notificacion.count({ where: { usuarioId, leidaEn: null } }),
    ]);
    res.json({ noLeidas, avisos });
  }),
);

notificacionesRutas.patch(
  "/:id/leida",
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const aviso = await prisma.notificacion.findUnique({ where: { id } });
    // Un aviso ajeno responde igual que uno inexistente, para no revelar cuáles hay.
    if (!aviso || aviso.usuarioId !== req.usuario!.id) throw noEncontrado("Aviso");
    res.json(aviso.leidaEn ? aviso : await prisma.notificacion.update({ where: { id }, data: { leidaEn: new Date() } }));
  }),
);

notificacionesRutas.post(
  "/leer-todas",
  ruta(async (req, res) => {
    const { count } = await prisma.notificacion.updateMany({ where: { usuarioId: req.usuario!.id, leidaEn: null }, data: { leidaEn: new Date() } });
    res.json({ marcadas: count });
  }),
);
