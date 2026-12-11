import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import type { Response } from "express";
import { config } from "../config";
import { invalido, noEncontrado } from "./errores";

// RNF-07: solo PDF de hasta 5 MB, guardados en disco y no en la base de datos.
const raiz = path.resolve(config.uploadsDir);

export const subirPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxArchivoBytes, files: 3 },
  fileFilter: (_req, archivo, cb) => {
    if (archivo.mimetype !== "application/pdf") return cb(invalido("Solo se aceptan archivos PDF"));
    cb(null, true);
  },
});

/** Guarda el PDF en uploads/<carpeta>/ con nombre aleatorio y devuelve la ruta relativa. */
export function guardarPdf(archivo: Express.Multer.File, carpeta: string): string {
  // El tipo MIME lo declara el cliente; se confirma con la firma real del archivo.
  if (archivo.buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw invalido("El archivo no es un PDF válido");
  }
  const relativa = path.posix.join(carpeta, `${crypto.randomUUID()}.pdf`);
  const destino = path.join(raiz, relativa);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, archivo.buffer);
  return relativa;
}

/** Nombre de archivo apto para la cabecera Content-Disposition: sin comillas, tildes ni saltos de línea. */
export const nombreSeguro = (nombre: string) =>
  nombre.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9._]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "archivo";

export function enviarPdf(res: Response, relativa: string | null | undefined, nombre: string) {
  if (!relativa) throw noEncontrado("Archivo");
  const absoluta = path.resolve(raiz, relativa);
  // La ruta debe quedar dentro de la carpeta de archivos (evita "../" hacia otras carpetas).
  if (!absoluta.startsWith(raiz + path.sep) || !fs.existsSync(absoluta)) throw noEncontrado("Archivo");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${nombreSeguro(nombre)}.pdf"`);
  fs.createReadStream(absoluta).pipe(res);
}
