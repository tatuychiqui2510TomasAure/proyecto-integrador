import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Error con código HTTP que el manejador central convierte en respuesta JSON. */
export class HttpError extends Error {
  constructor(
    public estado: number,
    mensaje: string,
    public detalles?: unknown,
  ) {
    super(mensaje);
  }
}

export const noEncontrado = (que: string) => new HttpError(404, `${que} no encontrado`);
export const prohibido = (mensaje = "No tiene permiso para esta acción") => new HttpError(403, mensaje);
export const conflicto = (mensaje: string) => new HttpError(409, mensaje);
export const invalido = (mensaje: string, detalles?: unknown) => new HttpError(400, mensaje, detalles);

/** Envuelve un controlador async para que sus errores lleguen al manejador central (Express 4). */
export const ruta =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
