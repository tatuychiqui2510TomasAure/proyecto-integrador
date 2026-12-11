import { Router } from "express";
import { z } from "zod";
import { registrarBitacora } from "../../lib/bitacora";
import { ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";

// RNF-05: un programa nuevo se agrega como dato, con sus requisitos (RN-01), sin tocar el código.
export const programasRutas = Router();

const esquema = z.object({
  nombre: z.string().trim().min(3),
  creditosMinimos: z.coerce.number().int().min(0),
  promedioMinimo: z.coerce.number().min(0).max(5),
  activo: z.boolean().optional(),
});

// Público: el registro de empresas, las ofertas y los filtros necesitan la lista.
programasRutas.get(
  "/",
  ruta(async (_req, res) => {
    res.json(await prisma.programa.findMany({ where: { activo: true }, orderBy: { nombre: "asc" } }));
  }),
);

programasRutas.post(
  "/",
  autenticar,
  autorizar("COORDINADOR"),
  ruta(async (req, res) => {
    const programa = await prisma.programa.create({ data: validar(esquema, req.body) });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "CREA_PROGRAMA", entidad: "Programa", entidadId: programa.id });
    res.status(201).json(programa);
  }),
);

programasRutas.patch(
  "/:id",
  autenticar,
  autorizar("COORDINADOR"),
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const programa = await prisma.programa.update({ where: { id }, data: validar(esquema.partial(), req.body) });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "EDITA_PROGRAMA", entidad: "Programa", entidadId: id });
    res.json(programa);
  }),
);
