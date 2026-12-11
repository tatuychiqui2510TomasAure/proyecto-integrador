import "dotenv/config";

function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

const SECRETO_DE_EJEMPLO = "cambie-este-secreto-por-uno-largo-y-aleatorio";
const jwtSecreto = requerida("JWT_SECRET");
if (jwtSecreto === SECRETO_DE_EJEMPLO || jwtSecreto.length < 32) {
  // Con el secreto público de .env.example cualquiera podría firmar tokens válidos.
  const mensaje = "JWT_SECRET es el de ejemplo o tiene menos de 32 caracteres. Genere uno con: node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\"";
  if (process.env.NODE_ENV === "production") throw new Error(mensaje);
  console.warn(`ADVERTENCIA: ${mensaje}`);
}

export const config = {
  puerto: Number(process.env.PORT ?? 4000),
  jwtSecreto,
  sesionMinutos: Number(process.env.SESION_MINUTOS ?? 30),
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
  uploadsDir: process.env.UPLOADS_DIR ?? "uploads",
  maxArchivoBytes: 5 * 1024 * 1024, // RNF-07
  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
  },
  remitente: process.env.CORREO_REMITENTE ?? "practicas@unipamplona.edu.co",
};
