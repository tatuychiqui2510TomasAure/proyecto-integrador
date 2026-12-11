import bcrypt from "bcryptjs";
import { compararBcrypt, hashBcrypt } from "../../lib/contrasenas";
import crypto from "node:crypto";
import { config } from "../../config";
import { registrarBitacora } from "../../lib/bitacora";
import { enviarCorreo } from "../../lib/correo";
import { HttpError, invalido } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { firmarToken } from "../../middlewares/autenticacion";

const COSTO_BCRYPT = 10;
const VIGENCIA_ENLACE_MS = 60 * 60 * 1000; // HU-02: el enlace vence en 1 hora
const VIGENCIA_BIENVENIDA_MS = 72 * 60 * 60 * 1000;

export const hashContrasena = (contrasena: string) => hashBcrypt(contrasena, COSTO_BCRYPT);

const sha256 = (valor: string) => crypto.createHash("sha256").update(valor).digest("hex");

// Hash fijo para comparar aunque el correo no exista y no revelar, por el tiempo de respuesta, qué cuentas hay.
const HASH_FICTICIO = bcrypt.hashSync("contrasena-ficticia", COSTO_BCRYPT);

/** HU-01 / RF-01 */
export async function iniciarSesion(correo: string, contrasena: string) {
  const usuario = await prisma.usuario.findUnique({ where: { correo: correo.toLowerCase() } });
  const coincide = await compararBcrypt(contrasena, usuario?.contrasenaHash ?? HASH_FICTICIO);

  if (!usuario || !coincide) {
    await registrarBitacora({ usuarioId: usuario?.id, accion: "LOGIN_FALLIDO", entidad: "Usuario", entidadId: usuario?.id });
    // El mensaje no dice si falló el correo o la contraseña.
    throw new HttpError(401, "Correo o contraseña incorrectos");
  }
  if (!usuario.activo) throw new HttpError(403, "La cuenta está desactivada. Comuníquese con coordinación.");

  await registrarBitacora({ usuarioId: usuario.id, accion: "LOGIN", entidad: "Usuario", entidadId: usuario.id });
  return { token: firmarToken(usuario), usuario: await perfilSesion(usuario.id) };
}

/** Datos que el frontend necesita para armar el panel del rol. */
export async function perfilSesion(usuarioId: number) {
  const u = await prisma.usuario.findUniqueOrThrow({
    where: { id: usuarioId },
    include: {
      estudiante: { include: { programa: true } },
      usuarioEmpresa: { include: { empresa: true } },
    },
  });
  return {
    id: u.id,
    correo: u.correo,
    nombre: u.nombre,
    rol: u.rol,
    estudiante: u.estudiante && {
      codigo: u.estudiante.codigo,
      programa: u.estudiante.programa.nombre,
      perfilCompleto: perfilCompleto(u.estudiante),
    },
    empresa: u.usuarioEmpresa && {
      id: u.usuarioEmpresa.empresa.id,
      razonSocial: u.usuarioEmpresa.empresa.razonSocial,
      estado: u.usuarioEmpresa.empresa.estado,
      cargo: u.usuarioEmpresa.cargo,
      esTutor: u.usuarioEmpresa.esTutor,
    },
  };
}

/** HU-04: el perfil está completo cuando tiene semestre, teléfono y hoja de vida. */
export function perfilCompleto(e: { semestre: number | null; telefono: string | null; hojaVidaRuta: string | null }) {
  return Boolean(e.semestre && e.telefono && e.hojaVidaRuta);
}

/** Crea un enlace de un solo uso para fijar contraseña; el token viaja solo en el correo. */
async function crearEnlaceContrasena(usuarioId: number, vigenciaMs: number) {
  const token = crypto.randomBytes(32).toString("hex");
  await prisma.tokenRecuperacion.create({
    data: { usuarioId, tokenHash: sha256(token), expira: new Date(Date.now() + vigenciaMs) },
  });
  return `${config.frontendUrl}/restablecer?token=${token}`;
}

/** HU-02 / RF-02: siempre responde igual para no revelar qué correos están registrados. */
export async function solicitarRecuperacion(correo: string) {
  const usuario = await prisma.usuario.findUnique({ where: { correo: correo.toLowerCase() } });
  if (!usuario || !usuario.activo) return;

  const enlace = await crearEnlaceContrasena(usuario.id, VIGENCIA_ENLACE_MS);
  await registrarBitacora({ usuarioId: usuario.id, accion: "SOLICITA_RECUPERACION", entidad: "Usuario", entidadId: usuario.id });
  await enviarCorreo(
    usuario.correo,
    "Recuperación de contraseña",
    `Hola ${usuario.nombre}:

Para crear una nueva contraseña abra este enlace (vence en 1 hora):
${enlace}

Si usted no lo solicitó, ignore este mensaje.`,
  );
}

/** HU-03: las cuentas creadas por coordinación reciben un enlace para fijar su contraseña. */
export async function enviarBienvenida(usuario: { id: number; correo: string; nombre: string }) {
  const enlace = await crearEnlaceContrasena(usuario.id, VIGENCIA_BIENVENIDA_MS);
  await enviarCorreo(
    usuario.correo,
    "Su cuenta en la plataforma de prácticas",
    `Hola ${usuario.nombre}:

Coordinación de prácticas creó su cuenta. Para definir su contraseña abra este enlace (vence en 72 horas):
${enlace}`,
  );
}

export async function restablecerContrasena(token: string, nueva: string) {
  const registro = await prisma.tokenRecuperacion.findUnique({ where: { tokenHash: sha256(token) } });
  if (!registro || registro.usadoEn || registro.expira < new Date()) {
    throw invalido("El enlace no es válido o ya venció. Solicite uno nuevo.");
  }
  await prisma.$transaction([
    prisma.usuario.update({ where: { id: registro.usuarioId }, data: { contrasenaHash: await hashContrasena(nueva) } }),
    // Se invalidan todos los enlaces pendientes del usuario, no solo el usado.
    prisma.tokenRecuperacion.updateMany({ where: { usuarioId: registro.usuarioId, usadoEn: null }, data: { usadoEn: new Date() } }),
  ]);
  await registrarBitacora({ usuarioId: registro.usuarioId, accion: "RESTABLECE_CONTRASENA", entidad: "Usuario", entidadId: registro.usuarioId });
}
