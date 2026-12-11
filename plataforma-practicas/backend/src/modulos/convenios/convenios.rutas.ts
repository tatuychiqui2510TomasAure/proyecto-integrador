import { Router } from "express";
import { z } from "zod";
import { enviarPdf, guardarPdf, subirPdf } from "../../lib/archivos";
import { registrarBitacora } from "../../lib/bitacora";
import { invalido, noEncontrado, prohibido, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { diasParaVencer, vigencia } from "./convenios.servicio";

// HU-07 / RF-07: registro de convenios con su documento soporte.
export const conveniosRutas = Router();
conveniosRutas.use(autenticar, autorizar("COORDINADOR", "EMPRESA"));

const fecha = z.coerce.date({ error: "Fecha no válida" });

const esquema = z
  .object({
    empresaId: z.coerce.number().int().positive(),
    numero: z.string().trim().min(3),
    fechaInicio: fecha,
    fechaFin: fecha,
  })
  .refine((d) => d.fechaFin > d.fechaInicio, { message: "La fecha de fin debe ser posterior a la de inicio", path: ["fechaFin"] });

const conVigencia = <T extends { fechaInicio: Date; fechaFin: Date; soporteRuta: string }>(c: T) => {
  const { soporteRuta: _omitida, ...resto } = c;
  return { ...resto, vigencia: vigencia(c), diasParaVencer: diasParaVencer(c) };
};

conveniosRutas.get(
  "/",
  ruta(async (req, res) => {
    const filtros = validar(
      z.object({
        empresaId: z.coerce.number().int().positive().optional(),
        vigencia: z.enum(["VIGENTE", "POR_VENCER", "VENCIDO", "FUTURO"]).optional(),
      }),
      req.query,
    );
    // Una empresa solo consulta sus propios convenios.
    const empresaId = req.usuario!.rol === "EMPRESA" ? req.usuario!.empresaId : filtros.empresaId;
    const convenios = await prisma.convenio.findMany({
      where: { empresaId },
      include: { empresa: { select: { id: true, razonSocial: true, nit: true } } },
      orderBy: { fechaFin: "asc" },
    });
    const resultado = convenios.map(conVigencia);
    res.json(filtros.vigencia ? resultado.filter((c) => c.vigencia === filtros.vigencia) : resultado);
  }),
);

conveniosRutas.post(
  "/",
  autorizar("COORDINADOR"),
  subirPdf.single("soporte"),
  ruta(async (req, res) => {
    const datos = validar(esquema, req.body);
    if (!req.file) throw invalido("Adjunte el documento soporte del convenio en PDF");
    const empresa = await prisma.empresa.findUnique({ where: { id: datos.empresaId } });
    if (!empresa) throw invalido("La empresa no existe");
    if (empresa.estado !== "APROBADA") throw invalido("Solo se registran convenios con empresas aprobadas");

    const convenio = await prisma.convenio.create({
      data: { ...datos, soporteRuta: guardarPdf(req.file, "convenios") },
      include: { empresa: { select: { id: true, razonSocial: true, nit: true } } },
    });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "REGISTRA_CONVENIO", entidad: "Convenio", entidadId: convenio.id });
    res.status(201).json(conVigencia(convenio));
  }),
);

/** Renovación o corrección: nuevas fechas y, si se adjunta, nuevo soporte. Reinicia el aviso. */
conveniosRutas.patch(
  "/:id",
  autorizar("COORDINADOR"),
  subirPdf.single("soporte"),
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const actual = await prisma.convenio.findUnique({ where: { id } });
    if (!actual) throw noEncontrado("Convenio");
    const parcial = validar(z.object({ fechaInicio: fecha.optional(), fechaFin: fecha.optional(), numero: z.string().trim().min(3).optional() }), req.body);
    const inicio = parcial.fechaInicio ?? actual.fechaInicio;
    const fin = parcial.fechaFin ?? actual.fechaFin;
    if (fin <= inicio) throw invalido("La fecha de fin debe ser posterior a la de inicio");

    const convenio = await prisma.convenio.update({
      where: { id },
      data: {
        ...parcial,
        soporteRuta: req.file ? guardarPdf(req.file, "convenios") : undefined,
        avisoEnviado: parcial.fechaFin ? null : undefined,
      },
      include: { empresa: { select: { id: true, razonSocial: true, nit: true } } },
    });
    await registrarBitacora({
      usuarioId: req.usuario!.id,
      accion: "ACTUALIZA_CONVENIO",
      entidad: "Convenio",
      entidadId: id,
      detalle: { fechaFinAnterior: actual.fechaFin.toISOString().slice(0, 10) },
    });
    res.json(conVigencia(convenio));
  }),
);

conveniosRutas.get(
  "/:id/soporte",
  ruta(async (req, res) => {
    const convenio = await prisma.convenio.findUnique({ where: { id: idParam(req.params.id) } });
    if (!convenio) throw noEncontrado("Convenio");
    if (req.usuario!.rol === "EMPRESA" && req.usuario!.empresaId !== convenio.empresaId) throw prohibido();
    enviarPdf(res, convenio.soporteRuta, `convenio-${convenio.numero}`);
  }),
);
