import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { ruta } from "../../lib/errores";
import { contrasenaSegura, correo, validar } from "../../lib/validar";
import { autenticar } from "../../middlewares/autenticacion";
import { registrarBitacora } from "../../lib/bitacora";
import * as servicio from "./auth.servicio";

export const authRutas = Router();

// Frena intentos de adivinar contraseñas: 10 intentos por IP cada 15 minutos.
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === "test" ? 1000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiados intentos. Espere unos minutos." },
});

// La recuperación lleva su propio contador: pedir enlaces no gasta los intentos de ingreso.
const limiteRecuperar = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === "test" ? 1000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Demasiadas solicitudes. Espere unos minutos." },
});

authRutas.post(
  "/login",
  limiteLogin,
  ruta(async (req, res) => {
    const datos = validar(z.object({ correo, contrasena: z.string().min(1) }), req.body);
    res.json(await servicio.iniciarSesion(datos.correo, datos.contrasena));
  }),
);

authRutas.get(
  "/yo",
  autenticar,
  ruta(async (req, res) => {
    res.json(await servicio.perfilSesion(req.usuario!.id));
  }),
);

// Con JWT el cierre real ocurre en el cliente al borrar el token; aquí se deja constancia.
authRutas.post(
  "/logout",
  autenticar,
  ruta(async (req, res) => {
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "LOGOUT", entidad: "Usuario", entidadId: req.usuario!.id });
    res.removeHeader("X-Token-Renovado");
    res.status(204).end();
  }),
);

authRutas.post(
  "/recuperar",
  limiteRecuperar,
  ruta(async (req, res) => {
    const datos = validar(z.object({ correo }), req.body);
    await servicio.solicitarRecuperacion(datos.correo);
    res.json({ mensaje: "Si el correo está registrado, recibirá un enlace para crear una nueva contraseña." });
  }),
);

authRutas.post(
  "/restablecer",
  limiteRecuperar,
  ruta(async (req, res) => {
    const datos = validar(z.object({ token: z.string().min(10), contrasena: contrasenaSegura }), req.body);
    await servicio.restablecerContrasena(datos.token, datos.contrasena);
    res.json({ mensaje: "Contraseña actualizada. Ya puede iniciar sesión." });
  }),
);
