import PDFDocument from "pdfkit";
import { config } from "../../config";

// HU-16 / RF-21: paz y salvo digital. Se genera al descargarlo, con los datos guardados
// en la práctica, y lleva un código con el que cualquiera puede verificar que es auténtico.

export interface DatosPazYSalvo {
  codigo: string;
  expedido: Date;
  estudiante: string;
  codigoEstudiante: string;
  programa: string;
  empresa: string;
  cargo: string;
  inicio: Date | null;
  fin: Date | null;
  nota: number;
}

const fecha = (d: Date | null) =>
  d ? d.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Bogota" }) : "sin fecha";

export const urlVerificacion = (codigo: string) => `${config.frontendUrl}/verificar/${codigo}`;

export function generarPazYSalvo(d: DatosPazYSalvo): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "LETTER", margins: { top: 72, bottom: 72, left: 80, right: 80 }, info: { Title: `Paz y salvo ${d.codigoEstudiante}` } });
    const partes: Buffer[] = [];
    doc.on("data", (p: Buffer) => partes.push(p));
    doc.on("end", () => resolve(Buffer.concat(partes)));
    doc.on("error", reject);

    const azul = "#1e3a8a";
    doc.fillColor(azul).font("Helvetica-Bold").fontSize(16).text("UNIVERSIDAD DE PAMPLONA", { align: "center" });
    doc.font("Helvetica").fontSize(11).text("Coordinación de Prácticas Profesionales", { align: "center" });
    doc.moveDown(0.5).strokeColor(azul).lineWidth(1.5).moveTo(80, doc.y).lineTo(532, doc.y).stroke();

    doc.moveDown(2).fillColor("#000").font("Helvetica-Bold").fontSize(18).text("PAZ Y SALVO DE PRÁCTICA PROFESIONAL", { align: "center" });
    doc.moveDown(2).font("Helvetica").fontSize(12).text("La Coordinación de Prácticas Profesionales hace constar que", { align: "justify" });
    doc.moveDown(0.8).font("Helvetica-Bold").fontSize(14).text(d.estudiante.toUpperCase(), { align: "center" });
    doc.font("Helvetica").fontSize(11).text(`Código ${d.codigoEstudiante} · ${d.programa}`, { align: "center" });

    doc.moveDown(1).fontSize(12).text(
      `culminó y aprobó su práctica profesional como "${d.cargo}" en ${d.empresa}, entre el ${fecha(d.inicio)} y el ${fecha(d.fin)}, ` +
        `con una nota final de ${d.nota.toFixed(2).replace(".", ",")} sobre 5,0, consolidada a partir de la evaluación del tutor de la empresa y de la evaluación académica.`,
      { align: "justify", lineGap: 3 },
    );
    doc.moveDown(1).text(
      "El plan de trabajo, los informes de avance y el informe final fueron aprobados, por lo que el estudiante se encuentra a paz y salvo con el proceso de prácticas profesionales.",
      { align: "justify", lineGap: 3 },
    );
    doc.moveDown(1).text(`Se expide en Pamplona el ${fecha(d.expedido)}.`);

    doc.moveDown(4).moveTo(206, doc.y).lineTo(406, doc.y).strokeColor("#000").lineWidth(0.7).stroke();
    doc.moveDown(0.3).font("Helvetica-Bold").fontSize(11).text("Coordinación de Prácticas Profesionales", { align: "center" });
    doc.font("Helvetica").fontSize(10).text("Documento generado por la plataforma de prácticas", { align: "center" });

    doc.fontSize(9).fillColor("#475569");
    doc.text(`Código de verificación: ${d.codigo}`, 80, 660, { align: "center", width: 452 });
    doc.text(`Verifique su autenticidad en ${urlVerificacion(d.codigo)}`, { align: "center", width: 452 });
    doc.end();
  });
}
