import type { TipoEvaluacion } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { nombreSeguro } from "../../lib/archivos";
import { avisar, enlacesPostulacion } from "../../lib/avisos";
import { registrarBitacora } from "../../lib/bitacora";
import { correosCoordinacion } from "../../lib/correo";
import { conflicto, noEncontrado, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { verificarAcceso } from "../postulaciones/postulaciones.servicio";
import { generarPazYSalvo } from "./paz-y-salvo";
import { notaRubrica, NOTA_APROBATORIA, PESOS, RUBRICAS } from "./rubricas";

// HU-16: evaluación del practicante (RF-19, RF-20) y paz y salvo digital (RF-21).

/** Verificación pública del paz y salvo: solo confirma que existe, sin datos sensibles como la nota. */
export const pazYSalvoPublico = Router();

pazYSalvoPublico.get(
  "/verificar/:codigo",
  ruta(async (req, res) => {
    const codigo = validar(z.string().uuid(), req.params.codigo);
    const p = await prisma.practica.findUnique({
      where: { pazYSalvoCodigo: codigo },
      include: { postulacion: { include: { estudiante: { include: { usuario: true, programa: true } }, oferta: { include: { empresa: true } } } } },
    });
    if (!p) throw noEncontrado("Paz y salvo");
    res.json({
      valido: true,
      estudiante: p.postulacion.estudiante.usuario.nombre,
      programa: p.postulacion.estudiante.programa.nombre,
      empresa: p.postulacion.oferta.empresa.razonSocial,
      expedido: p.pazYSalvoEn,
    });
  }),
);

export const evaluacionesRutas = Router();
evaluacionesRutas.use(autenticar);

evaluacionesRutas.get("/evaluaciones/rubricas", (_req, res) => {
  res.json({ rubricas: RUBRICAS, pesos: PESOS, notaAprobatoria: NOTA_APROBATORIA });
});

async function practicaConAcceso(id: number, usuario: Express.Request["usuario"]) {
  const practica = await prisma.practica.findUnique({
    where: { id },
    include: {
      postulacion: { include: { oferta: { include: { empresa: true } }, estudiante: { include: { usuario: true, programa: true } } } },
      evaluaciones: { include: { evaluador: { select: { nombre: true } } } },
    },
  });
  if (!practica) throw noEncontrado("Práctica");
  verificarAcceso(usuario!, practica.postulacion);
  return practica;
}

/** El estudiante ve sus evaluaciones cuando la práctica ya está Finalizada. */
evaluacionesRutas.get(
  "/practicas/:id/evaluaciones",
  ruta(async (req, res) => {
    const p = await practicaConAcceso(idParam(req.params.id), req.usuario);
    const oculto = req.usuario!.rol === "ESTUDIANTE" && p.postulacion.estado !== "FINALIZADA";
    res.json({ evaluaciones: oculto ? [] : p.evaluaciones, notaFinal: p.notaFinal, pazYSalvo: Boolean(p.pazYSalvoCodigo) });
  }),
);

const TIPO_POR_ROL: Partial<Record<string, TipoEvaluacion>> = { EMPRESA: "EMPRESA", COORDINADOR: "COORDINACION" };

/** RF-19 (empresa) y RF-20 (coordinación): cada uno diligencia su rúbrica una sola vez. */
evaluacionesRutas.post(
  "/practicas/:id/evaluaciones",
  autorizar("EMPRESA", "COORDINADOR"),
  ruta(async (req, res) => {
    const p = await practicaConAcceso(idParam(req.params.id), req.usuario);
    const tipo = TIPO_POR_ROL[req.usuario!.rol]!;
    const rubrica = RUBRICAS[tipo];
    const nota = z.number().min(0, "Mínimo 0,0").max(5, "Máximo 5,0").multipleOf(0.1, "Use una cifra decimal");
    const datos = validar(
      z.object({
        criterios: z.object(Object.fromEntries(rubrica.criterios.map((c) => [c.clave, nota]))).strict(),
        fortalezas: z.string().trim().max(1000).optional(),
        aspectosMejorar: z.string().trim().max(1000).optional(),
      }),
      req.body,
    );
    if (p.postulacion.estado !== "EN_EVALUACION") throw conflicto("La práctica se evalúa cuando está En evaluación");
    if (p.evaluaciones.some((e) => e.tipo === tipo)) throw conflicto("Esta evaluación ya fue registrada y no se puede modificar");

    const criterios = datos.criterios as Record<string, number>;
    const evaluacion = await prisma.evaluacion.create({
      data: {
        practicaId: p.id,
        tipo,
        evaluadorId: req.usuario!.id,
        criterios,
        nota: notaRubrica(criterios),
        fortalezas: datos.fortalezas || null,
        aspectosMejorar: datos.aspectosMejorar || null,
      },
    });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "REGISTRA_EVALUACION", entidad: "Evaluacion", entidadId: evaluacion.id, detalle: { tipo, nota: Number(evaluacion.nota) } });

    const estudiante = p.postulacion.estudiante.usuario.nombre;
    const completas = p.evaluaciones.length + 1 === 2;
    const otros = tipo === "EMPRESA" ? await correosCoordinacion() : [];
    if (otros.length) {
      await avisar(otros, {
        asunto: `Evaluación de la empresa registrada: ${estudiante}`,
        texto: `${p.postulacion.oferta.empresa.razonSocial} registró la rúbrica de desempeño de ${estudiante}.${completas ? " Ya están las dos evaluaciones: puede finalizar la práctica." : " Falta la evaluación académica."}`,
        enlaces: enlacesPostulacion(p.postulacionId),
      });
    }
    res.status(201).json(evaluacion);
  }),
);

/** RF-21: descarga del paz y salvo para el estudiante, su empresa y coordinación. */
evaluacionesRutas.get(
  "/practicas/:id/paz-y-salvo",
  ruta(async (req, res) => {
    const p = await practicaConAcceso(idParam(req.params.id), req.usuario);
    if (!p.pazYSalvoCodigo || !p.pazYSalvoEn || p.notaFinal === null) {
      throw conflicto("El paz y salvo se genera cuando la práctica finaliza con nota aprobatoria");
    }
    const e = p.postulacion.estudiante;
    const pdf = await generarPazYSalvo({
      codigo: p.pazYSalvoCodigo,
      expedido: p.pazYSalvoEn,
      estudiante: e.usuario.nombre,
      codigoEstudiante: e.codigo,
      programa: e.programa.nombre,
      empresa: p.postulacion.oferta.empresa.razonSocial,
      cargo: p.postulacion.oferta.titulo,
      inicio: p.fechaInicio,
      fin: p.fechaFin,
      nota: Number(p.notaFinal),
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${nombreSeguro(`paz-y-salvo-${e.codigo}`)}.pdf"`);
    res.send(pdf);
  }),
);
