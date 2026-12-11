import type { EstadoPostulacion, Rol } from "@prisma/client";

/**
 * Máquina de estados de la postulación (Figura 2 del informe de la Actividad 1).
 * Cada transición indica qué rol la puede hacer. Cualquier par (desde, hacia) que no
 * esté en esta tabla queda bloqueado. CERRADA representa Rechazada / Cancelada y
 * siempre exige causa (RN-07).
 */
export const TRANSICIONES: Record<EstadoPostulacion, Partial<Record<EstadoPostulacion, Rol[]>>> = {
  POSTULADO: {
    EN_REVISION: ["COORDINADOR"], // coordinación verifica requisitos (RF-12)
    CERRADA: ["COORDINADOR", "ESTUDIANTE"], // no cumple requisitos o el estudiante retira
  },
  EN_REVISION: {
    PRESELECCIONADO: ["EMPRESA"], // la empresa preselecciona y agenda entrevista (RF-13)
    CERRADA: ["EMPRESA", "COORDINADOR", "ESTUDIANTE"],
  },
  PRESELECCIONADO: {
    ACEPTADO: ["EMPRESA"],
    CERRADA: ["EMPRESA", "COORDINADOR", "ESTUDIANTE"], // no seleccionado
  },
  ACEPTADO: {
    EN_EJECUCION: ["COORDINADOR"], // autorización formal de inicio (RF-14, RN-06)
    CERRADA: ["COORDINADOR"],
  },
  EN_EJECUCION: {
    EN_EVALUACION: ["COORDINADOR"], // Actividad 4
    CERRADA: ["COORDINADOR"], // incumplimiento
  },
  EN_EVALUACION: {
    FINALIZADA: ["COORDINADOR"], // Actividad 4: requiere las dos evaluaciones (RN-08)
  },
  FINALIZADA: {},
  CERRADA: {},
};

/** Estados en los que la postulación sigue en proceso de selección. */
export const ESTADOS_ABIERTOS: EstadoPostulacion[] = ["POSTULADO", "EN_REVISION", "PRESELECCIONADO"];

/** Estados que cuentan como práctica asignada o en curso (RN-02). */
export const ESTADOS_PRACTICA: EstadoPostulacion[] = ["ACEPTADO", "EN_EJECUCION", "EN_EVALUACION"];

export const ORDEN_FLUJO: EstadoPostulacion[] = [
  "POSTULADO",
  "EN_REVISION",
  "PRESELECCIONADO",
  "ACEPTADO",
  "EN_EJECUCION",
  "EN_EVALUACION",
  "FINALIZADA",
];

export function puedeCambiarA(desde: EstadoPostulacion, hacia: EstadoPostulacion, rol: Rol) {
  return TRANSICIONES[desde][hacia]?.includes(rol) ?? false;
}

/** Transiciones que un rol tiene disponibles desde un estado (para mostrar botones en el panel). */
export function accionesDisponibles(desde: EstadoPostulacion, rol: Rol): EstadoPostulacion[] {
  return (Object.entries(TRANSICIONES[desde]) as [EstadoPostulacion, Rol[]][])
    .filter(([, roles]) => roles.includes(rol))
    .map(([hacia]) => hacia);
}
