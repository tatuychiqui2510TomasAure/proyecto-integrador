import jwt from "jsonwebtoken";
import type { Rol } from "@prisma/client";
import type { RequestHandler } from "express";
import { config } from "../config";
import { HttpError, prohibido } from "../lib/errores";
import { prisma } from "../lib/prisma";

export interface UsuarioSesion {
  id: number;
  rol: Rol;
  nombre: string;
  correo: string;
  empresaId?: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioSesion;
    }
  }
}

interface CargaToken {
  sub: string;
  rol: Rol;
}

export function firmarToken(usuario: { id: number; rol: Rol }) {
  return jwt.sign({ rol: usuario.rol }, config.jwtSecreto, {
    algorithm: "HS256",
    subject: String(usuario.id),
    expiresIn: `${config.sesionMinutos}m`,
  });
}

/**
 * RNF-01: exige un token válido. El token vence a los 30 minutos; cada petición
 * autenticada devuelve uno nuevo en la cabecera X-Token-Renovado, de modo que la
 * sesión solo expira tras 30 minutos sin actividad.
 */
export const autenticar: RequestHandler = async (req, res, next) => {
  try {
    const cabecera = req.headers.authorization ?? "";
    const token = cabecera.startsWith("Bearer ") ? cabecera.slice(7) : "";
    if (!token) throw new HttpError(401, "Debe iniciar sesión");

    let carga: CargaToken;
    try {
      // Solo se acepta HS256: un token con "alg: none" u otro algoritmo se rechaza.
      carga = jwt.verify(token, config.jwtSecreto, { algorithms: ["HS256"] }) as CargaToken;
    } catch {
      throw new HttpError(401, "La sesión expiró, inicie sesión de nuevo");
    }

    // Se consulta el usuario en cada petición para que desactivar una cuenta tenga efecto inmediato.
    const usuario = await prisma.usuario.findUnique({
      where: { id: Number(carga.sub) },
      include: { usuarioEmpresa: true },
    });
    if (!usuario || !usuario.activo) throw new HttpError(401, "La cuenta no está activa");
    // Sin empresa asociada, los filtros por empresaId quedarían vacíos y mostrarían datos de todas.
    if (usuario.rol === "EMPRESA" && !usuario.usuarioEmpresa) throw prohibido("La cuenta no está vinculada a ninguna empresa");

    req.usuario = {
      id: usuario.id,
      rol: usuario.rol,
      nombre: usuario.nombre,
      correo: usuario.correo,
      empresaId: usuario.usuarioEmpresa?.empresaId,
    };
    // Las consultas automáticas (por ejemplo, revisar avisos nuevos cada minuto) no cuentan
    // como actividad: si renovaran el token, la sesión nunca expiraría por inactividad.
    if (req.get("X-Segundo-Plano") !== "1") res.setHeader("X-Token-Renovado", firmarToken(usuario));
    next();
  } catch (e) {
    next(e);
  }
};

/** RBAC: permite continuar solo a los roles indicados. Se usa después de autenticar. */
export const autorizar =
  (...roles: Rol[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.usuario || !roles.includes(req.usuario.rol)) return next(prohibido());
    next();
  };
