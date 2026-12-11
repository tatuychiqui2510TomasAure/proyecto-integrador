import type { TipoEvaluacion } from "@prisma/client";

// HU-16: rúbricas de evaluación del practicante. Escala colombiana de 0,0 a 5,0.
// Criterios, pesos y nota mínima son un supuesto del equipo mientras la coordinación
// confirma el reglamento (igual que los 120 créditos y el promedio de 3,30 de RN-01).

export interface Criterio {
  clave: string;
  nombre: string;
  descripcion: string;
}

export const RUBRICAS: Record<TipoEvaluacion, { titulo: string; quien: string; criterios: Criterio[] }> = {
  EMPRESA: {
    titulo: "Rúbrica de desempeño del practicante",
    quien: "Tutor de la empresa",
    criterios: [
      { clave: "conocimientos", nombre: "Conocimientos técnicos", descripcion: "Aplica los conocimientos de su programa en las tareas asignadas." },
      { clave: "calidad", nombre: "Calidad del trabajo", descripcion: "Entrega trabajos completos, correctos y bien presentados." },
      { clave: "responsabilidad", nombre: "Responsabilidad y cumplimiento", descripcion: "Cumple horarios, plazos y compromisos del plan de trabajo." },
      { clave: "comunicacion", nombre: "Trabajo en equipo y comunicación", descripcion: "Se comunica con claridad y colabora con el equipo." },
      { clave: "iniciativa", nombre: "Iniciativa y aprendizaje", descripcion: "Propone mejoras y aprende de forma autónoma." },
    ],
  },
  COORDINACION: {
    titulo: "Evaluación académica",
    quien: "Coordinación de prácticas",
    criterios: [
      { clave: "plan", nombre: "Plan de trabajo", descripcion: "Pertinencia de los objetivos y actividades frente al programa." },
      { clave: "seguimiento", nombre: "Informes de avance", descripcion: "Entrega oportuna y calidad de los informes de seguimiento." },
      { clave: "informeFinal", nombre: "Informe final", descripcion: "Resultados, análisis y aprendizajes de la práctica." },
      { clave: "aporte", nombre: "Aporte a la formación", descripcion: "Relación de la práctica con las competencias del programa." },
    ],
  },
};

/** Peso de cada evaluación en la nota final (RN-08). */
export const PESOS: Record<TipoEvaluacion, number> = { EMPRESA: 0.5, COORDINACION: 0.5 };

/** Nota mínima para aprobar la práctica y recibir el paz y salvo. */
export const NOTA_APROBATORIA = 3.0;

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Promedio de los criterios de una rúbrica. */
export function notaRubrica(criterios: Record<string, number>) {
  const valores = Object.values(criterios);
  return redondear(valores.reduce((s, v) => s + v, 0) / valores.length);
}

/** RN-08: la nota final pondera las dos evaluaciones; sin ambas no hay nota. */
export function notaFinal(notas: Partial<Record<TipoEvaluacion, number>>) {
  if (notas.EMPRESA === undefined || notas.COORDINACION === undefined) return null;
  return redondear(notas.EMPRESA * PESOS.EMPRESA + notas.COORDINACION * PESOS.COORDINACION);
}
