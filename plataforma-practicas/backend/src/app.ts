import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config";
import { manejarErrores, rutaNoEncontrada } from "./middlewares/errores";
import { authRutas } from "./modulos/auth/auth.rutas";
import { conveniosRutas } from "./modulos/convenios/convenios.rutas";
import { empresasRutas } from "./modulos/empresas/empresas.rutas";
import { estudiantesRutas } from "./modulos/estudiantes/estudiantes.rutas";
import { evaluacionesRutas, pazYSalvoPublico } from "./modulos/evaluaciones/evaluaciones.rutas";
import { notificacionesRutas } from "./modulos/notificaciones/notificaciones.rutas";
import { ofertasRutas } from "./modulos/ofertas/ofertas.rutas";
import { postulacionesRutas } from "./modulos/postulaciones/postulaciones.rutas";
import { practicasRutas } from "./modulos/practicas/practicas.rutas";
import { reportesRutas } from "./modulos/reportes/reportes.rutas";
import { programasRutas } from "./modulos/programas/programas.rutas";
import { usuariosRutas } from "./modulos/usuarios/usuarios.rutas";

export function crearApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: config.frontendUrl, exposedHeaders: ["X-Token-Renovado"] }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/salud", (_req, res) => {
    res.json({ estado: "ok" });
  });

  // Actividad 2
  app.use("/api/auth", authRutas);
  app.use("/api/usuarios", usuariosRutas);
  app.use("/api/programas", programasRutas);
  app.use("/api/estudiantes", estudiantesRutas);
  app.use("/api/empresas", empresasRutas);
  app.use("/api/convenios", conveniosRutas);

  // Verificación pública del paz y salvo (Actividad 4). Va antes de los routers montados en
  // /api que exigen sesión para todas sus rutas.
  app.use("/api/paz-y-salvo", pazYSalvoPublico);

  // Actividad 3
  app.use("/api/ofertas", ofertasRutas);
  app.use("/api/postulaciones", postulacionesRutas);
  app.use("/api", practicasRutas);

  // Actividad 4
  app.use("/api/notificaciones", notificacionesRutas);
  app.use("/api/reportes", reportesRutas);
  app.use("/api", evaluacionesRutas);

  app.use(rutaNoEncontrada);
  app.use(manejarErrores);
  return app;
}
