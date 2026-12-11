import { registrarBitacora } from "../../lib/bitacora";
import { prisma } from "../../lib/prisma";

/**
 * RN-04: una oferta se cierra sola al pasar su fecha límite. Se ejecuta antes de
 * listar ofertas o de crear una postulación, así el dato siempre está al día sin
 * depender de una tarea programada.
 */
export async function cerrarOfertasVencidas() {
  const vencidas = await prisma.oferta.findMany({ where: { estado: "ABIERTA", fechaLimite: { lt: new Date() } }, select: { id: true } });
  if (vencidas.length === 0) return 0;
  await prisma.oferta.updateMany({ where: { id: { in: vencidas.map((o) => o.id) } }, data: { estado: "CERRADA" } });
  for (const o of vencidas) {
    await registrarBitacora({ accion: "CIERRA_OFERTA_FECHA", entidad: "Oferta", entidadId: o.id });
  }
  return vencidas.length;
}

/** Cupos ocupados: postulaciones aceptadas o que ya pasaron a práctica. */
export function cuposOcupados(ofertaId: number) {
  return prisma.postulacion.count({
    where: { ofertaId, estado: { in: ["ACEPTADO", "EN_EJECUCION", "EN_EVALUACION", "FINALIZADA"] } },
  });
}
