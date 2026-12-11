import { Prisma } from "@prisma/client";
import type { ErrorRequestHandler, RequestHandler } from "express";
import multer from "multer";
import { HttpError } from "../lib/errores";

export const rutaNoEncontrada: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Ruta no encontrada" });
};

// RNF-04: todos los errores salen en el mismo formato y sin detalles internos.
export const manejarErrores: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.estado).json({ error: err.message, detalles: err.detalles });
  }
  if (err instanceof multer.MulterError) {
    const mensaje = err.code === "LIMIT_FILE_SIZE" ? "El archivo supera el máximo de 5 MB" : "Archivo no permitido";
    return res.status(400).json({ error: mensaje });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    const campos = (err.meta?.target as string[] | undefined)?.join(", ");
    return res.status(409).json({ error: `Ya existe un registro con ese valor${campos ? ` (${campos})` : ""}` });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "La solicitud es demasiado grande" });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "JSON mal formado" });
  }
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor" });
};
