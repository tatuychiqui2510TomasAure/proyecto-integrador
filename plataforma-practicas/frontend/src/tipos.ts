export type Rol = "ESTUDIANTE" | "EMPRESA" | "COORDINADOR";
export type EstadoRegistro = "PENDIENTE" | "APROBADA" | "RECHAZADA";
export type Modalidad = "PRESENCIAL" | "REMOTA" | "HIBRIDA";
export type EstadoPostulacion =
  | "POSTULADO"
  | "EN_REVISION"
  | "PRESELECCIONADO"
  | "ACEPTADO"
  | "EN_EJECUCION"
  | "EN_EVALUACION"
  | "FINALIZADA"
  | "CERRADA";

export interface UsuarioSesion {
  id: number;
  correo: string;
  nombre: string;
  rol: Rol;
  estudiante: { codigo: string; programa: string; perfilCompleto: boolean } | null;
  empresa: { id: number; razonSocial: string; estado: EstadoRegistro; cargo: string; esTutor: boolean } | null;
}

export interface Programa {
  id: number;
  nombre: string;
  creditosMinimos: number;
  promedioMinimo: string;
}

export interface Usuario {
  id: number;
  correo: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  estudiante: { codigo: string; creditos: number; promedio: string; semestre: number | null; programa: { id: number; nombre: string } } | null;
  usuarioEmpresa: { cargo: string; esTutor: boolean; empresa: { id: number; razonSocial: string } } | null;
}

export interface Convenio {
  id: number;
  empresaId: number;
  numero: string;
  fechaInicio: string;
  fechaFin: string;
  vigencia: "VIGENTE" | "POR_VENCER" | "VENCIDO" | "FUTURO";
  diasParaVencer: number;
  empresa: { id: number; razonSocial: string; nit: string };
}

export interface Empresa {
  id: number;
  nit: string;
  razonSocial: string;
  sector: string;
  direccion: string;
  telefono: string;
  estado: EstadoRegistro;
  causaRechazo: string | null;
  creadoEn: string;
  usuarios: { cargo: string; usuario: { nombre: string; correo: string } }[];
  convenios: { id: number; numero: string; fechaFin: string }[];
}

export interface Oferta {
  id: number;
  titulo: string;
  descripcion: string;
  perfil: string;
  modalidad: Modalidad;
  ciudad: string;
  cupos: number;
  cuposDisponibles: number;
  fechaLimite: string;
  estado: "ABIERTA" | "CERRADA";
  empresa: { id: number; razonSocial: string; sector: string };
  programas: { id: number; nombre: string }[];
  _count: { postulaciones: number };
  yaPostulado?: boolean;
}

export interface Documento {
  id: number;
  tipo: "PLAN_TRABAJO" | "INFORME_AVANCE" | "INFORME_FINAL";
  estado: "EN_REVISION" | "APROBADO" | "DEVUELTO";
  observaciones: string | null;
  subidoEn: string;
  revisadoEn: string | null;
  revisadoPor: { nombre: string } | null;
}

export type TipoEvaluacion = "EMPRESA" | "COORDINACION";

export interface Evaluacion {
  id: number;
  tipo: TipoEvaluacion;
  criterios: Record<string, number>;
  nota: string;
  fortalezas: string | null;
  aspectosMejorar: string | null;
  creadoEn: string;
  evaluador: { nombre: string };
}

export interface Rubricas {
  rubricas: Record<TipoEvaluacion, { titulo: string; quien: string; criterios: { clave: string; nombre: string; descripcion: string }[] }>;
  pesos: Record<TipoEvaluacion, number>;
  notaAprobatoria: number;
}

export interface Notificacion {
  id: number;
  titulo: string;
  mensaje: string;
  enlace: string | null;
  leidaEn: string | null;
  creadoEn: string;
}

export interface Postulacion {
  id: number;
  fecha: string;
  estado: EstadoPostulacion;
  causaCierre: string | null;
  fechaEntrevista: string | null;
  soporteRuta: string | null;
  acciones: EstadoPostulacion[];
  oferta: { id: number; titulo: string; empresaId: number; modalidad: Modalidad; empresa: { razonSocial: string } };
  estudiante: {
    usuarioId: number;
    codigo: string;
    creditos: number;
    promedio: string;
    semestre: number | null;
    programa: { nombre: string; creditosMinimos: number; promedioMinimo: string };
    usuario: { nombre: string; correo: string };
  };
  practica: {
    id: number;
    fechaInicio: string | null;
    fechaFin: string | null;
    notaFinal: string | null;
    pazYSalvoCodigo: string | null;
    documentos: Documento[];
    evaluaciones: Evaluacion[];
  } | null;
  historial?: { id: number; anterior: EstadoPostulacion | null; nuevo: EstadoPostulacion; causa: string | null; fechaHora: string; usuario: { nombre: string; rol: Rol } }[];
}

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

export const NOMBRE_MODALIDAD: Record<Modalidad, string> = { PRESENCIAL: "Presencial", REMOTA: "Remota", HIBRIDA: "Híbrida" };

/** Día de un instante (postulación, solicitud, fecha límite) en la hora de Colombia. */
export const fecha = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" }) : "—";

/** Fechas de calendario sin hora (inicio y fin de convenios): se guardan a medianoche UTC. */
export const fechaDia = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "—";

/** Valor AAAA-MM-DD para un <input type="date"> a partir de un instante, en la hora local. */
export const diaLocal = (iso: string) => new Date(iso).toLocaleDateString("en-CA");

export const fechaHora = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" }) : "—";

export const NOMBRE_ESTADO_DOCUMENTO: Record<Documento["estado"], string> = { EN_REVISION: "en revisión", APROBADO: "aprobado", DEVUELTO: "devuelto" };
