import type { Convenio } from "@prisma/client";
import { registrarBitacora } from "../../lib/bitacora";
import { avisar } from "../../lib/avisos";
import { correosCoordinacion } from "../../lib/correo";
import { prisma } from "../../lib/prisma";

export const DIAS_AVISO = 30; // RF-08
const DIA_MS = 24 * 60 * 60 * 1000;

/** Fecha de hoy a medianoche UTC, para comparar con columnas DATE. */
export function hoy() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function diasParaVencer(c: Pick<Convenio, "fechaFin">) {
  return Math.round((c.fechaFin.getTime() - hoy().getTime()) / DIA_MS);
}

export function vigencia(c: Pick<Convenio, "fechaInicio" | "fechaFin">) {
  if (c.fechaInicio > hoy()) return "FUTURO" as const;
  const dias = diasParaVencer(c);
  if (dias < 0) return "VENCIDO" as const;
  return dias <= DIAS_AVISO ? ("POR_VENCER" as const) : ("VIGENTE" as const);
}

/** RN-03: la empresa tiene al menos un convenio que cubre la fecha de hoy. */
export async function tieneConvenioVigente(empresaId: number) {
  const n = await prisma.convenio.count({
    where: { empresaId, fechaInicio: { lte: hoy() }, fechaFin: { gte: hoy() } },
  });
  return n > 0;
}

/**
 * HU-07 / RF-08: avisa a coordinación y a la empresa de los convenios que vencen en
 * 30 días o menos. Cada convenio se avisa una sola vez (campo avisoEnviado).
 */
export async function avisarConveniosPorVencer() {
  const limite = new Date(hoy().getTime() + DIAS_AVISO * DIA_MS);
  const convenios = await prisma.convenio.findMany({
    where: { avisoEnviado: null, fechaFin: { gte: hoy(), lte: limite } },
    include: { empresa: { include: { usuarios: { include: { usuario: { select: { correo: true } } } } } } },
  });
  if (convenios.length === 0) return 0;

  const coordinacion = await correosCoordinacion();
  for (const c of convenios) {
    const fin = c.fechaFin.toISOString().slice(0, 10);
    const texto = `El convenio ${c.numero} con ${c.empresa.razonSocial} vence el ${fin} (en ${diasParaVencer(c)} días). Gestione su renovación para que la empresa pueda seguir publicando ofertas.`;
    await avisar([...coordinacion, ...c.empresa.usuarios.map((u) => u.usuario.correo)], {
      asunto: `Convenio ${c.numero} próximo a vencer`,
      texto,
      enlaces: { COORDINADOR: "/coordinacion/convenios", EMPRESA: "/empresa/datos" },
    });
    await prisma.convenio.update({ where: { id: c.id }, data: { avisoEnviado: new Date() } });
    await registrarBitacora({ accion: "AVISO_VENCIMIENTO", entidad: "Convenio", entidadId: c.id, detalle: { fechaFin: fin } });
  }
  return convenios.length;
}

/** Revisa los vencimientos al arrancar y luego cada 24 horas. */
export function programarAvisosConvenios() {
  const revisar = () => avisarConveniosPorVencer().catch((e) => console.error("[convenios] Error en avisos:", e));
  revisar();
  return setInterval(revisar, DIA_MS);
}
