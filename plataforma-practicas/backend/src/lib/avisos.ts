import type { Rol } from "@prisma/client";
import { enviarCorreo } from "./correo";
import { prisma } from "./prisma";

// HU-15 / RF-18: cada cambio relevante llega por correo y como aviso dentro de la plataforma.
// El aviso se guarda para los usuarios activos que tengan cuenta con ese correo.

/** Pantalla a la que lleva el aviso según el rol de quien lo recibe. */
export type Enlaces = Partial<Record<Rol, string>>;

const ENLACE_POR_DEFECTO: Record<Rol, string> = {
  ESTUDIANTE: "/estudiante/postulaciones",
  EMPRESA: "/empresa/postulantes",
  COORDINADOR: "/coordinacion/postulaciones",
};

/** Enlaces que abren directamente el detalle de una postulación en el panel de cada rol. */
export const enlacesPostulacion = (id: number): Enlaces => ({
  COORDINADOR: `/coordinacion/postulaciones?ver=${id}`,
  EMPRESA: `/empresa/postulantes?ver=${id}`,
});

interface Aviso {
  /** Asunto del correo y título del aviso. */
  asunto: string;
  /** Cuerpo del correo. */
  texto: string;
  /** Texto corto para la campana; si falta se usa el del correo. */
  resumen?: string;
  enlaces?: Enlaces;
}

export async function avisar(para: string | string[], aviso: Aviso) {
  const correos = [...new Set(Array.isArray(para) ? para : [para])];
  if (correos.length === 0) return;
  await enviarCorreo(correos, aviso.asunto, aviso.texto);
  try {
    const usuarios = await prisma.usuario.findMany({ where: { correo: { in: correos }, activo: true }, select: { id: true, rol: true } });
    await prisma.notificacion.createMany({
      data: usuarios.map((u) => ({
        usuarioId: u.id,
        titulo: aviso.asunto,
        mensaje: aviso.resumen ?? aviso.texto,
        enlace: aviso.enlaces?.[u.rol] ?? ENLACE_POR_DEFECTO[u.rol],
      })),
    });
  } catch (e) {
    // Igual que con el correo: un fallo del aviso no deshace la operación que lo originó.
    console.error("[avisos] No se pudo guardar el aviso:", (e as Error).message);
  }
}
