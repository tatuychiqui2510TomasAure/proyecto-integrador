import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { prisma } from "../../lib/prisma";
import type { Filtros, Indicadores, listarPostulaciones } from "./indicadores";

// HU-18 / RF-23: los archivos llevan exactamente los mismos datos del panel con los
// filtros aplicados, más el listado de postulaciones que cumplen esos filtros.

type Listado = Awaited<ReturnType<typeof listarPostulaciones>>;

export interface Reporte {
  ind: Indicadores;
  listado: Listado;
  filtros: { periodo: string; programa: string; empresa: string };
}

const n = (x: number | null, d = 1) => (x === null ? "Sin datos" : x.toLocaleString("es-CO", { maximumFractionDigits: d }));
const fecha = (d: Date | null) => (d ? d.toLocaleDateString("es-CO", { timeZone: "America/Bogota" }) : "");
const plural = (x: number, uno: string, varios: string) => `${x} ${x === 1 ? uno : varios}`;
/** Menos de un día se expresa en horas o minutos para no redondear a "0 días". */
const duracion = (dias: number | null) =>
  dias === null ? "Sin datos" : dias * 24 < 1 ? `${Math.max(1, Math.round(dias * 1440))} min` : dias < 1 ? `${n(dias * 24)} horas` : `${n(dias)} días`;
const cumple = (valor: number | null, ok: (v: number) => boolean) => (valor === null ? "Sin datos" : ok(valor) ? "Cumple" : "No cumple");

/** Nombres legibles de los filtros para el encabezado del archivo. */
export async function describirFiltros(f: Filtros) {
  const [programa, empresa] = await Promise.all([
    f.programaId ? prisma.programa.findUnique({ where: { id: f.programaId }, select: { nombre: true } }) : null,
    f.empresaId ? prisma.empresa.findUnique({ where: { id: f.empresaId }, select: { razonSocial: true } }) : null,
  ]);
  return { periodo: f.periodo ?? "Todos", programa: programa?.nombre ?? "Todos", empresa: empresa?.razonSocial ?? "Todas" };
}

/** Filas de la tabla de indicadores; la usan el Excel y el PDF. */
export function filasIndicadores(i: Indicadores) {
  return [
    {
      codigo: "Ind-01",
      nombre: "Digitalización del proceso",
      valor: i.ind01.valor === null ? "Sin datos" : `${n(i.ind01.valor)} %`,
      meta: `Mínimo ${i.ind01.meta} %`,
      estado: cumple(i.ind01.valor, (v) => v >= i.ind01.meta),
      detalle: `${i.ind01.tramitados} de ${i.ind01.esperados} formatos esperados`,
    },
    {
      codigo: "Ind-02",
      nombre: "Tiempo de respuesta a una postulación",
      valor: duracion(i.ind02.valorDias),
      meta: `Máximo ${n(i.ind02.metaDias)} días (línea base ${i.ind02.lineaBaseDias})`,
      estado: cumple(i.ind02.valorDias, (v) => v <= i.ind02.metaDias),
      detalle: `${i.ind02.respondidas} respondidas, ${i.ind02.sinRespuesta} sin respuesta${i.ind02.reduccion === null ? "" : `, reducción ${n(i.ind02.reduccion)} %`}`,
    },
    {
      codigo: "Ind-03",
      nombre: "Cobertura de empresas y ofertas",
      valor: `${i.ind03.ofertasPublicadas} ofertas`,
      meta: "",
      estado: "",
      detalle: `${plural(i.ind03.empresasAprobadas, "empresa validada", "empresas validadas")}, ${i.ind03.empresasConConvenio} con convenio vigente, ${i.ind03.empresasConOfertas} con ofertas; ${i.ind03.ofertasAbiertas} abiertas, ${i.ind03.cupos} cupos`,
    },
    {
      codigo: "Ind-04",
      nombre: "Cumplimiento de evaluaciones",
      valor: i.ind04.valor === null ? "Sin datos" : `${n(i.ind04.valor)} %`,
      meta: `Mínimo ${i.ind04.meta} % en ${i.ind04.plazoDias} días`,
      estado: cumple(i.ind04.valor, (v) => v >= i.ind04.meta),
      detalle: `${i.ind04.enPlazo} a tiempo, ${i.ind04.fueraDePlazo} fuera de plazo, ${i.ind04.pendientesEnPlazo} dentro del plazo`,
    },
  ];
}

const COLUMNAS_GRUPO = ["Nombre", "Postulaciones", "Prácticas", "Finalizadas", "Nota promedio"];
const filaGrupo = (g: Indicadores["porPrograma"][number]) => [g.nombre, g.postulaciones, g.practicas, g.finalizadas, g.notaPromedio];
const COLUMNAS_LISTADO = ["Estudiante", "Código", "Programa", "Empresa", "Oferta", "Fecha de postulación", "Estado", "Inicio", "Fin", "Nota final", "Paz y salvo"];

// ------------------------------------------------------------------------- Excel

export async function generarExcel({ ind, listado, filtros }: Reporte): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "Plataforma de Prácticas Profesionales";
  libro.created = new Date();

  const encabezado = (hoja: ExcelJS.Worksheet, titulo: string) => {
    hoja.addRow([titulo]).font = { bold: true, size: 14 };
    hoja.addRow([`Periodo: ${filtros.periodo} · Programa: ${filtros.programa} · Empresa: ${filtros.empresa}`]);
    hoja.addRow([`Generado: ${new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" })}`]);
    hoja.addRow([]);
  };
  const tabla = (hoja: ExcelJS.Worksheet, columnas: string[], filas: (string | number | Date | boolean | null)[][]) => {
    const cabecera = hoja.addRow(columnas);
    cabecera.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cabecera.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F5FA8" } }));
    for (const f of filas) hoja.addRow(f);
    hoja.columns.forEach((col, i) => (col.width = Math.max(12, ...[columnas[i] ?? "", ...filas.map((f) => String(f[i] ?? ""))].map((s) => Math.min(60, s.length + 2)))));
  };

  const h1 = libro.addWorksheet("Indicadores");
  encabezado(h1, "Indicadores de prácticas profesionales");
  tabla(h1, ["Código", "Indicador", "Valor", "Meta", "Estado", "Detalle"], filasIndicadores(ind).map((f) => [f.codigo, f.nombre, f.valor, f.meta, f.estado, f.detalle]));
  h1.addRow([]);
  const r = ind.resumen;
  tabla(h1, ["Resumen", "Total"], [
    ["Postulaciones", r.postulaciones],
    ["Prácticas asignadas", r.practicas],
    ["Finalizadas", r.finalizadas],
    ["Aprobadas", r.aprobadas],
    ["Nota promedio", r.notaPromedio],
  ]);

  const h2 = libro.addWorksheet("Por estado");
  encabezado(h2, "Postulaciones por estado");
  tabla(h2, ["Estado", "Postulaciones"], r.porEstado.map((e) => [e.nombre, e.total]));

  const h3 = libro.addWorksheet("Por programa");
  encabezado(h3, "Resultados por programa");
  tabla(h3, COLUMNAS_GRUPO, ind.porPrograma.map(filaGrupo));

  const h4 = libro.addWorksheet("Por empresa");
  encabezado(h4, "Resultados por empresa");
  tabla(h4, COLUMNAS_GRUPO, ind.porEmpresa.map(filaGrupo));

  const h5 = libro.addWorksheet("Postulaciones");
  encabezado(h5, "Listado de postulaciones");
  tabla(
    h5,
    COLUMNAS_LISTADO,
    listado.map((p) => [p.estudiante, p.codigo, p.programa, p.empresa, p.oferta, p.fecha, p.estado, p.inicio, p.fin, p.nota, p.pazYSalvo ? "Sí" : "No"]),
  );
  for (const c of [6, 8, 9]) h5.getColumn(c).numFmt = "dd/mm/yyyy";
  h5.getColumn(10).numFmt = "0.00";
  h5.views = [{ state: "frozen", ySplit: 5 }];

  return Buffer.from(await libro.xlsx.writeBuffer());
}

// --------------------------------------------------------------------------- PDF

export function generarPdf({ ind, listado, filtros }: Reporte): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", layout: "landscape", margin: 40, bufferPages: true, info: { Title: "Reporte de prácticas profesionales" } });
    const partes: Buffer[] = [];
    doc.on("data", (p: Buffer) => partes.push(p));
    doc.on("end", () => resolve(Buffer.concat(partes)));
    doc.on("error", reject);

    const azul = "#1f5fa8";
    const ancho = doc.page.width - 80;

    const titulo = (t: string) => {
      if (doc.y > doc.page.height - 140) doc.addPage();
      doc.moveDown(0.8).fillColor(azul).font("Helvetica-Bold").fontSize(12).text(t, 40).moveDown(0.3);
    };

    /** Tabla simple con cabecera azul; parte en páginas nuevas cuando se llena. */
    const tabla = (columnas: { t: string; w: number; derecha?: boolean }[], filas: string[][]) => {
      const total = columnas.reduce((s, c) => s + c.w, 0);
      const anchos = columnas.map((c) => (c.w / total) * ancho);
      const fila = (celdas: string[], cabecera: boolean) => {
        doc.font(cabecera ? "Helvetica-Bold" : "Helvetica").fontSize(8);
        const alto = Math.max(...celdas.map((c, i) => doc.heightOfString(c, { width: anchos[i] - 6 }))) + 6;
        if (doc.y + alto > doc.page.height - 50) {
          doc.addPage();
          if (!cabecera) fila(columnas.map((c) => c.t), true);
        }
        const y = doc.y;
        if (cabecera) doc.rect(40, y, ancho, alto).fill(azul);
        let x = 40;
        celdas.forEach((c, i) => {
          doc.fillColor(cabecera ? "#ffffff" : "#1e293b").text(c, x + 3, y + 3, { width: anchos[i] - 6, align: columnas[i].derecha ? "right" : "left" });
          x += anchos[i];
        });
        doc.y = y + alto;
        if (!cabecera) doc.moveTo(40, doc.y).lineTo(40 + ancho, doc.y).lineWidth(0.3).strokeColor("#cbd5e1").stroke();
      };
      fila(columnas.map((c) => c.t), true);
      for (const f of filas) fila(f, false);
      if (filas.length === 0) doc.font("Helvetica").fontSize(8).fillColor("#64748b").text("Sin datos con estos filtros.", 43, doc.y + 3);
    };

    doc.fillColor(azul).font("Helvetica-Bold").fontSize(16).text("Reporte de prácticas profesionales", 40, 40);
    doc.fillColor("#334155").font("Helvetica").fontSize(9)
      .text(`Universidad de Pamplona · Coordinación de Prácticas Profesionales`)
      .text(`Periodo: ${filtros.periodo} · Programa: ${filtros.programa} · Empresa: ${filtros.empresa}`)
      .text(`Generado: ${new Date().toLocaleString("es-CO", { timeZone: "America/Bogota" })}`);

    titulo("Indicadores");
    tabla(
      [{ t: "Código", w: 7 }, { t: "Indicador", w: 22 }, { t: "Valor", w: 11 }, { t: "Meta", w: 17 }, { t: "Estado", w: 9 }, { t: "Detalle", w: 34 }],
      filasIndicadores(ind).map((f) => [f.codigo, f.nombre, f.valor, f.meta, f.estado, f.detalle]),
    );

    const r = ind.resumen;
    titulo("Resumen y postulaciones por estado");
    tabla(
      [{ t: "Concepto", w: 3 }, { t: "Total", w: 1, derecha: true }],
      [
        ["Postulaciones", String(r.postulaciones)],
        ["Prácticas asignadas", String(r.practicas)],
        ["Finalizadas", String(r.finalizadas)],
        ["Aprobadas", String(r.aprobadas)],
        ["Nota promedio", n(r.notaPromedio, 2)],
        ...r.porEstado.map((e) => [`Estado: ${e.nombre}`, String(e.total)]),
      ],
    );

    const grupos = (t: string, filas: Indicadores["porPrograma"]) => {
      titulo(t);
      tabla(
        [{ t: "Nombre", w: 5 }, { t: "Postulaciones", w: 2, derecha: true }, { t: "Prácticas", w: 2, derecha: true }, { t: "Finalizadas", w: 2, derecha: true }, { t: "Nota promedio", w: 2, derecha: true }],
        filas.map((g) => [g.nombre, String(g.postulaciones), String(g.practicas), String(g.finalizadas), n(g.notaPromedio, 2)]),
      );
    };
    grupos("Por programa", ind.porPrograma);
    grupos("Por empresa", ind.porEmpresa);

    titulo("Listado de postulaciones");
    tabla(
      COLUMNAS_LISTADO.map((t, i) => ({ t, w: [14, 8, 12, 13, 14, 8, 10, 7, 7, 6, 6][i], derecha: i === 9 })),
      listado.map((p) => [p.estudiante, p.codigo, p.programa, p.empresa, p.oferta, fecha(p.fecha), p.estado, fecha(p.inicio), fecha(p.fin), p.nota === null ? "" : n(p.nota, 2), p.pazYSalvo ? "Sí" : "No"]),
    );

    // Pie con número de página.
    const paginas = doc.bufferedPageRange();
    for (let i = 0; i < paginas.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0; // el pie va dentro del margen inferior sin abrir otra página
      doc.font("Helvetica").fontSize(8).fillColor("#64748b").text(`Página ${i + 1} de ${paginas.count}`, 40, doc.page.height - 30, { width: ancho, align: "right", lineBreak: false });
    }
    doc.end();
  });
}
