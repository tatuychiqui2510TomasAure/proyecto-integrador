import nodemailer from "nodemailer";
import { config } from "../config";
import { prisma } from "./prisma";

// Sin SMTP configurado los correos se escriben en la consola (desarrollo y pruebas).
const transporte = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    })
  : nodemailer.createTransport({ jsonTransport: true });

/** Últimos correos enviados; las pruebas los leen para obtener enlaces. */
export const bandejaPruebas: { para: string; asunto: string; texto: string }[] = [];

export async function enviarCorreo(para: string | string[], asunto: string, texto: string) {
  const destinatarios = Array.isArray(para) ? para : [para];
  if (destinatarios.length === 0) return;
  for (const d of destinatarios) bandejaPruebas.push({ para: d, asunto, texto });
  if (bandejaPruebas.length > 50) bandejaPruebas.splice(0, bandejaPruebas.length - 50);
  try {
    await transporte.sendMail({ from: config.remitente, to: destinatarios, subject: asunto, text: texto });
    if (!config.smtp.host && process.env.NODE_ENV !== "test") {
      console.log(`[correo] Para: ${destinatarios.join(", ")} | ${asunto}\n${texto}\n`);
    }
  } catch (e) {
    // Un fallo de correo no debe deshacer la operación que lo originó.
    console.error("[correo] No se pudo enviar:", (e as Error).message);
  }
}

/** Correos de todos los coordinadores activos. */
export async function correosCoordinacion() {
  const coordinadores = await prisma.usuario.findMany({ where: { rol: "COORDINADOR", activo: true }, select: { correo: true } });
  return coordinadores.map((c) => c.correo);
}
