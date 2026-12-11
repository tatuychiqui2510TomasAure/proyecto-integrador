import { Router } from "express";
import { z } from "zod";
import { ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { registrarBitacora } from "../../lib/bitacora";
import { describirFiltros, generarExcel, generarPdf } from "./exportar";
import { calcularIndicadores, listarPostulaciones, periodoDe } from "./indicadores";

// HU-17 / RF-22: panel de indicadores para coordinación.
export const reportesRutas = Router();
reportesRutas.use(autenticar, autorizar("COORDINADOR"));

export const esquemaFiltros = z.object({
  periodo: z
    .string()
    .regex(/^\d{4}-[12]$/, "Use el formato AAAA-1 o AAAA-2")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  programaId: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
  empresaId: z.coerce.number().int().positive().optional().or(z.literal("").transform(() => undefined)),
});

/** Opciones de los filtros: periodos con postulaciones, programas y empresas aprobadas. */
reportesRutas.get(
  "/filtros",
  ruta(async (_req, res) => {
    const [fechas, programas, empresas] = await Promise.all([
      prisma.postulacion.findMany({ select: { fecha: true } }),
      prisma.programa.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
      prisma.empresa.findMany({ where: { estado: "APROBADA" }, select: { id: true, razonSocial: true }, orderBy: { razonSocial: "asc" } }),
    ]);
    const periodos = [...new Set([periodoDe(new Date()), ...fechas.map((f) => periodoDe(f.fecha))])].sort().reverse();
    res.json({ periodos, programas, empresas });
  }),
);

/** HU-18 / RF-23: descarga en Excel o PDF con los mismos datos del panel y los filtros aplicados. */
reportesRutas.get(
  "/exportar",
  ruta(async (req, res) => {
    const { formato, ...filtros } = validar(esquemaFiltros.extend({ formato: z.enum(["xlsx", "pdf"]) }), req.query);
    const [ind, listado, nombres] = await Promise.all([calcularIndicadores(filtros), listarPostulaciones(filtros), describirFiltros(filtros)]);
    const reporte = { ind, listado, filtros: nombres };
    const archivo = await (formato === "xlsx" ? generarExcel(reporte) : generarPdf(reporte));
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "EXPORTA_REPORTE", entidad: "Reporte", detalle: { formato, ...filtros } });

    const nombre = `reporte-practicas-${filtros.periodo ?? "todos"}-${new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" })}.${formato}`;
    res.setHeader(
      "Content-Type",
      formato === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${nombre}"`);
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
    res.send(archivo);
  }),
);

reportesRutas.get(
  "/resumen",
  ruta(async (req, res) => {
    res.json(await calcularIndicadores(validar(esquemaFiltros, req.query)));
  }),
);
