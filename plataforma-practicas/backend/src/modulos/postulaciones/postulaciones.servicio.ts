import type { EstadoPostulacion, Prisma, Programa } from "@prisma/client";
import { guardarPdf } from "../../lib/archivos";
import { registrarBitacora } from "../../lib/bitacora";
import { randomUUID } from "node:crypto";
import { avisar, enlacesPostulacion } from "../../lib/avisos";
import { NOTA_APROBATORIA, notaFinal } from "../evaluaciones/rubricas";
import { correosCoordinacion } from "../../lib/correo";
import { conflicto, HttpError, invalido, noEncontrado, prohibido } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import type { UsuarioSesion } from "../../middlewares/autenticacion";
import { perfilCompleto } from "../auth/auth.servicio";
import { cerrarOfertasVencidas } from "../ofertas/ofertas.servicio";
import { ESTADOS_ABIERTOS, ESTADOS_PRACTICA, puedeCambiarA } from "./estados";

export const NOMBRE_ESTADO: Record<EstadoPostulacion, string> = {
  POSTULADO: "Postulado",
  EN_REVISION: "En revisión",
  PRESELECCIONADO: "Preseleccionado",
  ACEPTADO: "Aceptado",
  EN_EJECUCION: "En ejecución",
  EN_EVALUACION: "En evaluación",
  FINALIZADA: "Finalizada",
  CERRADA: "Rechazada / Cancelada",
};

/** RN-01: créditos y promedio mínimos del programa. Devuelve lo que falta, vacío si cumple. */
export function requisitosFaltantes(e: { creditos: number; promedio: Prisma.Decimal | number }, p: Programa) {
  const faltan: string[] = [];
  if (e.creditos < p.creditosMinimos) faltan.push(`Créditos aprobados: tiene ${e.creditos}, se requieren ${p.creditosMinimos}`);
  if (Number(e.promedio) < Number(p.promedioMinimo)) {
    faltan.push(`Promedio: tiene ${Number(e.promedio).toFixed(2)}, se requiere ${Number(p.promedioMinimo).toFixed(2)}`);
  }
  return faltan;
}

/** HU-10 / CU-03: el estudiante se postula a una oferta abierta. */
export async function postularse(
  estudianteId: number,
  ofertaId: number,
  archivos: { hojaVida?: Express.Multer.File; soporte?: Express.Multer.File },
) {
  await cerrarOfertasVencidas();
  const [estudiante, oferta] = await Promise.all([
    prisma.estudiante.findUnique({ where: { usuarioId: estudianteId }, include: { programa: true, usuario: true } }),
    prisma.oferta.findUnique({ where: { id: ofertaId }, include: { programas: true, empresa: { include: { usuarios: { include: { usuario: true } } } } } }),
  ]);
  if (!estudiante) throw noEncontrado("Estudiante");
  if (!oferta) throw noEncontrado("Oferta");
  if (oferta.estado !== "ABIERTA") throw conflicto("La oferta ya está cerrada");
  if (!oferta.programas.some((p) => p.id === estudiante.programaId)) throw conflicto("La oferta no está dirigida a su programa");

  // HU-04: con el perfil incompleto no puede postularse.
  if (!perfilCompleto(estudiante)) throw conflicto("Complete su perfil (semestre, teléfono y hoja de vida) antes de postularse");

  // Flujo alterno A: no cumple requisitos académicos.
  const faltan = requisitosFaltantes(estudiante, estudiante.programa);
  if (faltan.length) throw new HttpError(422, "No cumple los requisitos académicos para postularse", faltan);

  // Flujo alterno C (RN-02): ya tiene una práctica asignada o en curso.
  const enPractica = await prisma.postulacion.count({ where: { estudianteId, estado: { in: ESTADOS_PRACTICA } } });
  if (enPractica) throw conflicto("Ya tiene una práctica asignada o en ejecución");

  if (await prisma.postulacion.findUnique({ where: { estudianteId_ofertaId: { estudianteId, ofertaId } } })) {
    throw conflicto("Ya se postuló a esta oferta");
  }

  // Flujo alterno B (RNF-07) lo resuelve guardarPdf. Si no adjunta hoja de vida, se usa la del perfil.
  const hojaVidaRuta = archivos.hojaVida ? guardarPdf(archivos.hojaVida, "postulaciones") : estudiante.hojaVidaRuta!;
  const soporteRuta = archivos.soporte ? guardarPdf(archivos.soporte, "postulaciones") : null;

  const postulacion = await prisma.$transaction(async (tx) => {
    const p = await tx.postulacion.create({ data: { estudianteId, ofertaId, hojaVidaRuta, soporteRuta } });
    await tx.historialEstado.create({ data: { postulacionId: p.id, anterior: null, nuevo: "POSTULADO", usuarioId: estudianteId } });
    await registrarBitacora({ usuarioId: estudianteId, accion: "POSTULA", entidad: "Postulacion", entidadId: p.id, detalle: { ofertaId } }, tx);
    return p;
  });

  const aviso = `${estudiante.usuario.nombre} (${estudiante.codigo}) se postuló a la oferta "${oferta.titulo}" de ${oferta.empresa.razonSocial}.`;
  await avisar(await correosCoordinacion(), {
    asunto: "Nueva postulación para verificar",
    texto: `${aviso}\nVerifique los requisitos en el panel de postulaciones.`,
    resumen: aviso,
    enlaces: enlacesPostulacion(postulacion.id),
  });
  await avisar(
    oferta.empresa.usuarios.map((u) => u.usuario.correo),
    { asunto: "Nueva postulación a su oferta", texto: aviso, enlaces: enlacesPostulacion(postulacion.id) },
  );
  return postulacion;
}

/** Comprueba que el usuario puede actuar sobre esta postulación según su rol. */
export function verificarAcceso(
  usuario: UsuarioSesion,
  p: { estudianteId: number; oferta: { empresaId: number } },
) {
  if (usuario.rol === "ESTUDIANTE" && p.estudianteId !== usuario.id) throw prohibido();
  if (usuario.rol === "EMPRESA" && p.oferta.empresaId !== usuario.empresaId) throw prohibido();
}

interface DatosCambio {
  causa?: string;
  fechaEntrevista?: Date;
  /** Lo calcula el servicio al finalizar; viaja al aviso del cambio. */
  notaFinal?: number;
}

/**
 * Único punto donde cambia el estado de una postulación (servicio de estados de la
 * arquitectura). Valida la transición y el rol, aplica las reglas de negocio de cada
 * paso y escribe el historial (RN-09) dentro de la misma transacción.
 */
export async function cambiarEstado(postulacionId: number, hacia: EstadoPostulacion, usuario: UsuarioSesion, datos: DatosCambio = {}) {
  const resultado = await prisma.$transaction(async (tx) => {
    // Bloquea la fila para que dos cambios simultáneos no partan del mismo estado.
    await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE id = ${postulacionId} FOR UPDATE`;
    const p = await tx.postulacion.findUnique({
      where: { id: postulacionId },
      include: { oferta: true, estudiante: { include: { programa: true } }, practica: { include: { documentos: true } } },
    });
    if (!p) throw noEncontrado("Postulación");
    verificarAcceso(usuario, p);

    if (!puedeCambiarA(p.estado, hacia, usuario.rol)) {
      throw conflicto(`No se puede pasar de "${NOMBRE_ESTADO[p.estado]}" a "${NOMBRE_ESTADO[hacia]}" con el rol ${usuario.rol.toLowerCase()}`);
    }
    if (hacia === "CERRADA" && !datos.causa) throw invalido("Debe indicar la causa del rechazo o cancelación"); // RN-07

    const extra: Prisma.PostulacionUpdateInput = {};
    const cerradasEnCascada: number[] = [];

    if (hacia === "EN_REVISION") {
      // RF-12: coordinación solo avanza la postulación si se cumplen los requisitos (RN-01).
      const faltan = requisitosFaltantes(p.estudiante, p.estudiante.programa);
      if (faltan.length) throw new HttpError(422, "El estudiante no cumple los requisitos; cierre la postulación con esa causa", faltan);
    }

    if (hacia === "PRESELECCIONADO" && datos.fechaEntrevista) extra.fechaEntrevista = datos.fechaEntrevista;

    if (hacia === "ACEPTADO") {
      const aceptados = await tx.postulacion.count({ where: { ofertaId: p.ofertaId, estado: { in: [...ESTADOS_PRACTICA, "FINALIZADA"] } } });
      if (aceptados >= p.oferta.cupos) throw conflicto("La oferta ya no tiene cupos disponibles");
      const otraPractica = await tx.postulacion.count({ where: { estudianteId: p.estudianteId, estado: { in: ESTADOS_PRACTICA } } });
      if (otraPractica) throw conflicto("El estudiante ya fue aceptado en otra práctica"); // RN-02

      await tx.practica.create({ data: { postulacionId: p.id } });

      // RN-05: las demás postulaciones abiertas del estudiante pasan a Cancelada.
      const otras = await tx.postulacion.findMany({
        where: { estudianteId: p.estudianteId, id: { not: p.id }, estado: { in: ESTADOS_ABIERTOS } },
      });
      for (const o of otras) {
        const causa = "Cancelada automáticamente: el estudiante fue aceptado en otra oferta (RN-05)";
        await tx.postulacion.update({ where: { id: o.id }, data: { estado: "CERRADA", causaCierre: causa } });
        await tx.historialEstado.create({ data: { postulacionId: o.id, anterior: o.estado, nuevo: "CERRADA", usuarioId: usuario.id, causa } });
        cerradasEnCascada.push(o.id);
      }

      // RN-04: al llenar los cupos la oferta se cierra sola.
      if (aceptados + 1 >= p.oferta.cupos) {
        await tx.oferta.update({ where: { id: p.ofertaId }, data: { estado: "CERRADA" } });
        await registrarBitacora({ usuarioId: usuario.id, accion: "CIERRA_OFERTA_CUPOS", entidad: "Oferta", entidadId: p.ofertaId }, tx);
      }
    }

    if (hacia === "EN_EJECUCION") {
      // RN-06: sin plan de trabajo aprobado no se autoriza el inicio.
      const planAprobado = p.practica?.documentos.some((d) => d.tipo === "PLAN_TRABAJO" && d.estado === "APROBADO");
      if (!planAprobado) throw conflicto("El plan de trabajo debe estar aprobado antes de autorizar el inicio");
      await tx.practica.update({ where: { postulacionId: p.id }, data: { fechaInicio: new Date() } });
    }

    if (hacia === "EN_EVALUACION") {
      // HU-14: la práctica pasa a evaluación cuando coordinación aprobó el informe final.
      const finalAprobado = p.practica?.documentos.some((d) => d.tipo === "INFORME_FINAL" && d.estado === "APROBADO");
      if (!finalAprobado) throw conflicto("El informe final debe estar aprobado antes de pasar la práctica a evaluación");
      await tx.practica.update({ where: { postulacionId: p.id }, data: { fechaFin: new Date() } });
    }

    if (hacia === "FINALIZADA") {
      // RN-08: la nota final se consolida solo con las evaluaciones de empresa y coordinación.
      const evaluaciones = await tx.evaluacion.findMany({ where: { practicaId: p.practica!.id } });
      const nota = notaFinal(Object.fromEntries(evaluaciones.map((e) => [e.tipo, Number(e.nota)])));
      if (nota === null) throw conflicto("Faltan evaluaciones: la nota final requiere la de la empresa y la de coordinación (RN-08)");
      // RF-21: el paz y salvo solo se expide si la práctica se aprueba.
      const aprobada = nota >= NOTA_APROBATORIA;
      await tx.practica.update({
        where: { postulacionId: p.id },
        data: { notaFinal: nota, pazYSalvoCodigo: aprobada ? randomUUID() : null, pazYSalvoEn: aprobada ? new Date() : null },
      });
      datos.notaFinal = nota;
    }

    const actualizada = await tx.postulacion.update({
      where: { id: p.id },
      data: { ...extra, estado: hacia, causaCierre: hacia === "CERRADA" ? datos.causa : undefined },
    });
    await tx.historialEstado.create({
      data: { postulacionId: p.id, anterior: p.estado, nuevo: hacia, usuarioId: usuario.id, causa: datos.causa },
    });
    await registrarBitacora(
      { usuarioId: usuario.id, accion: "CAMBIA_ESTADO", entidad: "Postulacion", entidadId: p.id, detalle: { anterior: p.estado, nuevo: hacia } },
      tx,
    );
    return { actualizada, anterior: p.estado, cerradasEnCascada };
  });

  await notificarCambio(resultado.actualizada.id, resultado.anterior, datos, usuario);
  for (const id of resultado.cerradasEnCascada) await notificarCambio(id, null, {}, usuario);
  return resultado.actualizada;
}

/**
 * HU-15 / RF-18: cada cambio de estado se avisa (correo y aviso en la plataforma) al
 * estudiante, a la empresa de la oferta y a coordinación, salvo a quien hizo el cambio.
 */
async function notificarCambio(postulacionId: number, anterior: EstadoPostulacion | null, datos: DatosCambio, actor: UsuarioSesion) {
  const p = await prisma.postulacion.findUnique({
    where: { id: postulacionId },
    include: {
      estudiante: { include: { usuario: true } },
      oferta: { include: { empresa: { include: { usuarios: { include: { usuario: { select: { correo: true } } } } } } } },
    },
  });
  if (!p) return;
  const cambio = `${anterior ? `de ${NOMBRE_ESTADO[anterior]} ` : ""}a ${NOMBRE_ESTADO[p.estado]}`;
  const extra: string[] = [];
  if (p.causaCierre && p.estado === "CERRADA") extra.push(`Causa: ${p.causaCierre}`);
  if (datos.notaFinal !== undefined) {
    const aprobada = datos.notaFinal >= NOTA_APROBATORIA;
    extra.push(`Nota final: ${datos.notaFinal.toFixed(2)}. ${aprobada ? "Práctica aprobada; el paz y salvo ya está disponible en la plataforma." : `No alcanza la nota mínima de ${NOTA_APROBATORIA.toFixed(1)}; no se expide paz y salvo.`}`);
  }
  if (datos.fechaEntrevista) extra.push(`Entrevista programada: ${datos.fechaEntrevista.toLocaleString("es-CO", { timeZone: "America/Bogota" })}`);
  const noEsActor = (correo: string) => correo !== actor.correo;

  const estudiante = p.estudiante.usuario;
  if (noEsActor(estudiante.correo)) {
    const resumen = `Su postulación a "${p.oferta.titulo}" (${p.oferta.empresa.razonSocial}) cambió ${cambio}.`;
    await avisar(estudiante.correo, {
      asunto: `Su postulación está ${NOMBRE_ESTADO[p.estado]}`,
      texto: [`Hola ${estudiante.nombre}:`, "", resumen, ...extra].join("\n"),
      resumen: [resumen, ...extra].join(" "),
    });
  }

  const resumen = `La postulación de ${estudiante.nombre} a "${p.oferta.titulo}" (${p.oferta.empresa.razonSocial}) cambió ${cambio}.`;
  const otros = [...p.oferta.empresa.usuarios.map((u) => u.usuario.correo), ...(await correosCoordinacion())].filter(noEsActor);
  await avisar(otros, {
    asunto: `Postulación ${NOMBRE_ESTADO[p.estado]}: ${estudiante.nombre}`,
    texto: [resumen, ...extra].join("\n"),
    enlaces: enlacesPostulacion(p.id),
  });
}
