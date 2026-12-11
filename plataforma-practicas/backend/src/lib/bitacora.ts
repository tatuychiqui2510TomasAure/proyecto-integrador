import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type Cliente = Prisma.TransactionClient | typeof prisma;

/** RF-24: registra quién hizo qué y cuándo. Acepta la transacción en curso. */
export function registrarBitacora(
  datos: { usuarioId?: number | null; accion: string; entidad: string; entidadId?: number; detalle?: Prisma.InputJsonValue },
  cliente: Cliente = prisma,
) {
  return cliente.bitacora.create({ data: { ...datos, usuarioId: datos.usuarioId ?? null } });
}
