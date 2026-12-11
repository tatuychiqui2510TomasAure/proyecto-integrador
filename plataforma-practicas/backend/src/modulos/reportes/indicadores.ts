import type { EstadoPostulacion, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { hoy } from "../convenios/convenios.servicio";
import { NOMBRE_ESTADO } from "../postulaciones/postulaciones.servicio";
import { NOTA_APROBATORIA } from "../evaluaciones/rubricas";

// HU-17 / RF-22: indicadores Ind-01 a Ind-04 de la propuesta, filtrables por periodo
// académico, programa y empresa. HU-18 exporta exactamente estos mismos datos.

/** Ind-02: tiempo de respuesta del proceso manual según la propuesta (5 a 15 días hábiles). */
export const LINEA_BASE_RESPUESTA_DIAS = 10;
/** Ind-02: la propuesta busca reducir el tiempo en un 60 %. */
export const META_REDUCCION = 0.6;
/** Ind-01: meta de digitalización de la propuesta. */
export const META_DIGITALIZACION = 90;
/** Ind-04: plazo para que la empresa evalúe desde que la práctica pasa a evaluación (supuesto hasta conocer el calendario académico). */
export const PLAZO_EVALUACION_DIAS = 15;
/** Ind-04: meta de cumplimiento (supuesto del equipo). */
export const META_CUMPLIMIENTO = 90;

const DIA_MS = 86_400_000;

export interface Filtros {
  periodo?: string; // "2026-2": semestre 1 = enero a junio, semestre 2 = julio a diciembre
  programaId?: number;
  empresaId?: number;
}

/** Rango de fechas de un periodo académico "AAAA-S". */
export function rangoPeriodo(periodo: string) {
  const [anio, semestre] = periodo.split("-").map(Number);
  const desde = new Date(Date.UTC(anio, semestre === 1 ? 0 : 6, 1));
  const hasta = new Date(Date.UTC(semestre === 1 ? anio : anio + 1, semestre === 1 ? 6 : 0, 1));
  return { desde, hasta };
}

export const periodoDe = (d: Date) => `${d.getUTCFullYear()}-${d.getUTCMonth() < 6 ? 1 : 2}`;

const porcentaje = (parte: number, total: number) => (total === 0 ? null : Math.round((parte / total) * 1000) / 10);
const promedio = (xs: number[]) => (xs.length === 0 ? null : Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) / 100);

/** Formatos que una práctica debe haber tramitado según la etapa a la que llegó. */
const ETAPA: Partial<Record<EstadoPostulacion, number>> = { ACEPTADO: 1, EN_EJECUCION: 1, EN_EVALUACION: 2, FINALIZADA: 3 };

/** Las mismas condiciones para el panel y para los listados exportados (HU-18). */
export function wherePostulaciones(f: Filtros): Prisma.PostulacionWhereInput {
  const rango = f.periodo ? rangoPeriodo(f.periodo) : null;
  return {
    fecha: rango ? { gte: rango.desde, lt: rango.hasta } : undefined,
    estudiante: f.programaId ? { programaId: f.programaId } : undefined,
    oferta: f.empresaId ? { empresaId: f.empresaId } : undefined,
  };
}

/** RF-23: listado de postulaciones con los filtros del panel. */
export async function listarPostulaciones(f: Filtros) {
  const lista = await prisma.postulacion.findMany({
    where: wherePostulaciones(f),
    include: {
      estudiante: { include: { usuario: { select: { nombre: true } }, programa: { select: { nombre: true } } } },
      oferta: { include: { empresa: { select: { razonSocial: true } } } },
      practica: { select: { fechaInicio: true, fechaFin: true, notaFinal: true, pazYSalvoCodigo: true } },
    },
    orderBy: [{ fecha: "desc" }],
  });
  return lista.map((p) => ({
    estudiante: p.estudiante.usuario.nombre,
    codigo: p.estudiante.codigo,
    programa: p.estudiante.programa.nombre,
    empresa: p.oferta.empresa.razonSocial,
    oferta: p.oferta.titulo,
    fecha: p.fecha,
    estado: NOMBRE_ESTADO[p.estado],
    inicio: p.practica?.fechaInicio ?? null,
    fin: p.practica?.fechaFin ?? null,
    nota: p.practica?.notaFinal != null ? Number(p.practica.notaFinal) : null,
    pazYSalvo: Boolean(p.practica?.pazYSalvoCodigo),
  }));
}

export async function calcularIndicadores(f: Filtros) {
  const rango = f.periodo ? rangoPeriodo(f.periodo) : null;
  const postulaciones = await prisma.postulacion.findMany({
    where: wherePostulaciones(f),
    include: {
      historial: { include: { usuario: { select: { rol: true } } }, orderBy: { fechaHora: "asc" } },
      practica: { include: { documentos: true, evaluaciones: true } },
      oferta: { include: { empresa: { select: { id: true, razonSocial: true } } } },
      estudiante: { include: { programa: { select: { id: true, nombre: true } } } },
    },
  });

  // ---- Ind-01: tasa de digitalización -------------------------------------------------
  // Formatos esperados por etapa: plan de trabajo (desde Aceptado); informes de avance y
  // final (desde En evaluación); rúbrica de la empresa y evaluación académica (Finalizada).
  // Se cuentan como tramitados los aprobados o registrados en la plataforma.
  let esperados = 0;
  let tramitados = 0;
  for (const p of postulaciones) {
    const etapa = ETAPA[p.estado] ?? 0; // las canceladas no cuentan
    if (!p.practica || etapa === 0) continue;
    const aprobado = (t: string) => p.practica!.documentos.some((d) => d.tipo === t && d.estado === "APROBADO");
    esperados += 1;
    tramitados += aprobado("PLAN_TRABAJO") ? 1 : 0;
    if (etapa >= 2) {
      esperados += 2;
      tramitados += (aprobado("INFORME_AVANCE") ? 1 : 0) + (aprobado("INFORME_FINAL") ? 1 : 0);
    }
    if (etapa >= 3) {
      esperados += 2;
      tramitados += Math.min(p.practica.evaluaciones.length, 2);
    }
  }

  // ---- Ind-02: tiempo de respuesta a una postulación ----------------------------------
  // Días entre la postulación y el primer cambio de estado hecho por coordinación o empresa.
  const tiempos: number[] = [];
  let sinRespuesta = 0;
  for (const p of postulaciones) {
    const respuesta = p.historial.find((h) => h.anterior !== null && h.usuario.rol !== "ESTUDIANTE");
    if (respuesta) tiempos.push((respuesta.fechaHora.getTime() - p.fecha.getTime()) / DIA_MS);
    else if (p.estado === "POSTULADO") sinRespuesta++;
  }
  const respuestaDias = promedio(tiempos);
  const metaDias = Math.round(LINEA_BASE_RESPUESTA_DIAS * (1 - META_REDUCCION) * 10) / 10;

  // ---- Ind-03: cobertura de empresas y ofertas ----------------------------------------
  const filtroEmpresa: Prisma.EmpresaWhereInput = f.empresaId ? { id: f.empresaId } : {};
  const filtroOferta: Prisma.OfertaWhereInput = {
    empresaId: f.empresaId,
    creadoEn: rango ? { gte: rango.desde, lt: rango.hasta } : undefined,
    programas: f.programaId ? { some: { id: f.programaId } } : undefined,
  };
  const [empresasAprobadas, empresasConConvenio, ofertas] = await Promise.all([
    prisma.empresa.count({ where: { ...filtroEmpresa, estado: "APROBADA" } }),
    prisma.empresa.count({ where: { ...filtroEmpresa, estado: "APROBADA", convenios: { some: { fechaInicio: { lte: hoy() }, fechaFin: { gte: hoy() } } } } }),
    prisma.oferta.findMany({ where: filtroOferta, select: { estado: true, cupos: true, empresaId: true } }),
  ]);
  const empresasConOfertas = new Set(ofertas.map((o) => o.empresaId)).size;

  // ---- Ind-04: cumplimiento de evaluaciones de la empresa -----------------------------
  // Prácticas que entraron a evaluación: en plazo si la empresa evaluó dentro de los días
  // definidos; fuera de plazo si evaluó tarde o si el plazo venció sin evaluación.
  let enPlazo = 0;
  let fueraDePlazo = 0;
  let pendientesEnPlazo = 0;
  for (const p of postulaciones) {
    const entrada = p.historial.find((h) => h.nuevo === "EN_EVALUACION");
    if (!entrada || !p.practica) continue;
    const limite = entrada.fechaHora.getTime() + PLAZO_EVALUACION_DIAS * DIA_MS;
    const empresa = p.practica.evaluaciones.find((e) => e.tipo === "EMPRESA");
    if (empresa) (empresa.creadoEn.getTime() <= limite ? enPlazo++ : fueraDePlazo++);
    else if (Date.now() > limite) fueraDePlazo++;
    else pendientesEnPlazo++;
  }

  // ---- Resumen del proceso ------------------------------------------------------------
  const porEstado = (Object.keys(NOMBRE_ESTADO) as EstadoPostulacion[]).map((estado) => ({
    estado,
    nombre: NOMBRE_ESTADO[estado],
    total: postulaciones.filter((p) => p.estado === estado).length,
  }));
  const notas = postulaciones.filter((p) => p.practica?.notaFinal != null).map((p) => Number(p.practica!.notaFinal));

  const agrupar = (clave: (p: (typeof postulaciones)[number]) => { id: number; nombre: string }) => {
    const grupos = new Map<number, { id: number; nombre: string; postulaciones: number; practicas: number; finalizadas: number; notas: number[] }>();
    for (const p of postulaciones) {
      const k = clave(p);
      const g = grupos.get(k.id) ?? { ...k, postulaciones: 0, practicas: 0, finalizadas: 0, notas: [] };
      g.postulaciones++;
      if (p.practica && p.estado !== "CERRADA") g.practicas++;
      if (p.estado === "FINALIZADA") g.finalizadas++;
      if (p.practica?.notaFinal != null) g.notas.push(Number(p.practica.notaFinal));
      grupos.set(k.id, g);
    }
    return [...grupos.values()]
      .map(({ notas: n, ...g }) => ({ ...g, notaPromedio: promedio(n) }))
      .sort((a, b) => b.postulaciones - a.postulaciones || a.nombre.localeCompare(b.nombre));
  };

  return {
    filtros: f,
    generado: new Date(),
    ind01: { valor: porcentaje(tramitados, esperados), tramitados, esperados, meta: META_DIGITALIZACION },
    ind02: {
      valorDias: respuestaDias,
      respondidas: tiempos.length,
      sinRespuesta,
      lineaBaseDias: LINEA_BASE_RESPUESTA_DIAS,
      metaDias,
      reduccion: respuestaDias === null ? null : porcentaje(LINEA_BASE_RESPUESTA_DIAS - respuestaDias, LINEA_BASE_RESPUESTA_DIAS),
    },
    ind03: {
      empresasAprobadas,
      empresasConConvenio,
      empresasConOfertas,
      ofertasPublicadas: ofertas.length,
      ofertasAbiertas: ofertas.filter((o) => o.estado === "ABIERTA").length,
      cupos: ofertas.reduce((s, o) => s + o.cupos, 0),
    },
    ind04: {
      valor: porcentaje(enPlazo, enPlazo + fueraDePlazo),
      enPlazo,
      fueraDePlazo,
      pendientesEnPlazo,
      plazoDias: PLAZO_EVALUACION_DIAS,
      meta: META_CUMPLIMIENTO,
    },
    resumen: {
      postulaciones: postulaciones.length,
      practicas: postulaciones.filter((p) => p.practica && p.estado !== "CERRADA").length,
      finalizadas: postulaciones.filter((p) => p.estado === "FINALIZADA").length,
      aprobadas: notas.filter((n) => n >= NOTA_APROBATORIA).length,
      notaPromedio: promedio(notas),
      porEstado,
    },
    porPrograma: agrupar((p) => p.estudiante.programa),
    porEmpresa: agrupar((p) => ({ id: p.oferta.empresa.id, nombre: p.oferta.empresa.razonSocial })),
  };
}

export type Indicadores = Awaited<ReturnType<typeof calcularIndicadores>>;
