// Piezas que comparten los tres paneles para mostrar una postulación.
import { useState } from "react";
import { api, abrirPdf } from "../api";
import { fechaHora, NOMBRE_ESTADO, type Documento, type EstadoPostulacion, type Postulacion, NOMBRE_ESTADO_DOCUMENTO } from "../tipos";
import { Aviso, Boton, Campo, DialogoCausa, Entrada, Insignia, Modal, mensajeError } from "./ui";

const FLUJO: EstadoPostulacion[] = ["POSTULADO", "EN_REVISION", "PRESELECCIONADO", "ACEPTADO", "EN_EJECUCION", "EN_EVALUACION", "FINALIZADA"];

/** Barra de puntos del prototipo: los siete estados con el actual resaltado. */
export function BarraEstados({ estado, historial }: { estado: EstadoPostulacion; historial?: { nuevo: EstadoPostulacion }[] }) {
  // Si está cerrada, se marca hasta el último estado alcanzado antes del cierre.
  const ultimo = estado === "CERRADA" ? historial?.filter((h) => h.nuevo !== "CERRADA").at(-1)?.nuevo ?? "POSTULADO" : estado;
  const indice = FLUJO.indexOf(ultimo);
  return (
    <ol className="flex items-center gap-1" aria-label={`Estado: ${NOMBRE_ESTADO[estado]}`}>
      {FLUJO.map((e, i) => (
        <li key={e} className="flex flex-1 items-center gap-1" title={NOMBRE_ESTADO[e]}>
          <span
            className={`h-3 w-3 shrink-0 rounded-full ${
              i < indice ? "bg-marca-600" : i === indice ? (estado === "CERRADA" ? "bg-red-500 ring-4 ring-red-100" : "bg-marca-600 ring-4 ring-marca-100") : "bg-slate-200"
            }`}
          />
          {i < FLUJO.length - 1 && <span className={`h-0.5 flex-1 ${i < indice ? "bg-marca-600" : "bg-slate-200"}`} />}
        </li>
      ))}
    </ol>
  );
}

const NOMBRE_DOC: Record<Documento["tipo"], string> = { PLAN_TRABAJO: "plan de trabajo", INFORME_AVANCE: "informe de avance", INFORME_FINAL: "informe final" };

interface Evento {
  clave: string;
  fecha: string;
  que: string;
  quien: string;
  detalle?: string | null;
  documento: boolean;
}

/**
 * HU-15 / RF-17: historial de la práctica con quién, qué y cuándo. Une los cambios de estado
 * (RN-09) con la carga y la revisión de cada documento de seguimiento.
 */
export function Historial({ p }: { p: Pick<Postulacion, "historial" | "practica" | "estudiante"> }) {
  const eventos: Evento[] = (p.historial ?? []).map((h) => ({
    clave: `e${h.id}`,
    fecha: h.fechaHora,
    que: `${h.anterior ? `${NOMBRE_ESTADO[h.anterior]} → ` : ""}${NOMBRE_ESTADO[h.nuevo]}`,
    quien: h.usuario.nombre,
    detalle: h.causa && `Causa: ${h.causa}`,
    documento: false,
  }));
  for (const d of p.practica?.documentos ?? []) {
    eventos.push({ clave: `s${d.id}`, fecha: d.subidoEn, que: `Cargó el ${NOMBRE_DOC[d.tipo]}`, quien: p.estudiante.usuario.nombre, documento: true });
    if (d.revisadoEn && d.estado !== "EN_REVISION") {
      eventos.push({
        clave: `r${d.id}`,
        fecha: d.revisadoEn,
        que: `${d.estado === "APROBADO" ? "Aprobó" : "Devolvió"} el ${NOMBRE_DOC[d.tipo]}`,
        quien: d.revisadoPor?.nombre ?? "Coordinación",
        detalle: d.observaciones && `Observaciones: ${d.observaciones}`,
        documento: true,
      });
    }
  }
  eventos.sort((a, b) => a.fecha.localeCompare(b.fecha));

  return (
    <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
      {eventos.map((e) => (
        <li key={e.clave} className="relative text-sm">
          <span className={`absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full ${e.documento ? "bg-slate-400" : "bg-marca-600"}`} aria-hidden="true" />
          <p className={e.documento ? "text-slate-700" : "font-medium"}>{e.que}</p>
          <p className="text-xs text-slate-500">
            {fechaHora(e.fecha)} · {e.quien}
          </p>
          {e.detalle && <p className="text-xs text-slate-600">{e.detalle}</p>}
        </li>
      ))}
    </ol>
  );
}

const TEXTO_ACCION: Partial<Record<EstadoPostulacion, string>> = {
  EN_REVISION: "Requisitos verificados",
  PRESELECCIONADO: "Preseleccionar",
  ACEPTADO: "Aceptar",
  EN_EJECUCION: "Autorizar inicio",
  EN_EVALUACION: "Pasar a evaluación",
  FINALIZADA: "Finalizar",
};

/** Botones con las transiciones que el backend reporta como disponibles para el rol. */
export function AccionesPostulacion({ p, alCambiar, textoCerrar = "Rechazar" }: { p: Postulacion; alCambiar: () => void; textoCerrar?: string }) {
  const [error, setError] = useState("");
  const [cerrando, setCerrando] = useState(false);
  const [entrevista, setEntrevista] = useState(false);
  const [fechaEntrevista, setFechaEntrevista] = useState("");

  const cambiar = async (estado: EstadoPostulacion, extra: object = {}) => {
    setError("");
    try {
      await api.patch(`/postulaciones/${p.id}/estado`, { estado, ...extra });
      alCambiar();
    } catch (e) {
      setError(mensajeError(e));
      throw e;
    }
  };

  if (p.acciones.length === 0) return null;
  // Una práctica ya asignada no se "rechaza": se cancela (por incumplimiento u otra causa).
  if (p.estado === "ACEPTADO" || p.estado === "EN_EJECUCION") textoCerrar = "Cancelar práctica";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {p.acciones
          .filter((a) => a !== "CERRADA")
          .map((a) => (
            <Boton key={a} onClick={() => (a === "PRESELECCIONADO" ? setEntrevista(true) : cambiar(a).catch(() => undefined))}>
              {TEXTO_ACCION[a]}
            </Boton>
          ))}
        {p.acciones.includes("CERRADA") && (
          <Boton variante="peligro" onClick={() => setCerrando(true)}>
            {textoCerrar}
          </Boton>
        )}
      </div>
      <Aviso>{error}</Aviso>

      <DialogoCausa
        titulo={`${textoCerrar} postulación`}
        etiqueta="Causa (queda registrada en el historial y se envía al estudiante)"
        abierto={cerrando}
        alCerrar={() => setCerrando(false)}
        alConfirmar={(causa) => cambiar("CERRADA", { causa })}
      />
      <Modal titulo="Preseleccionar candidato" abierto={entrevista} alCerrar={() => setEntrevista(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            await cambiar("PRESELECCIONADO", fechaEntrevista ? { fechaEntrevista: new Date(fechaEntrevista).toISOString() } : {}).then(
              () => setEntrevista(false),
              () => setEntrevista(false),
            );
          }}
        >
          <Campo etiqueta="Fecha y hora de la entrevista o prueba técnica (opcional)">
            <Entrada type="datetime-local" value={fechaEntrevista} onChange={(e) => setFechaEntrevista(e.target.value)} />
          </Campo>
          <div className="flex justify-end">
            <Boton type="submit">Preseleccionar</Boton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function EnlacesArchivos({ p }: { p: Postulacion }) {
  const [error, setError] = useState("");
  const abrir = (ruta: string) => abrirPdf(ruta).catch((e) => setError(mensajeError(e)));
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button className="text-marca-600 underline" onClick={() => abrir(`/postulaciones/${p.id}/hoja-vida`)}>
        Hoja de vida
      </button>
      {p.soporteRuta && (
        <button className="text-marca-600 underline" onClick={() => abrir(`/postulaciones/${p.id}/soporte`)}>
          Soporte
        </button>
      )}
      {p.practica?.documentos
        .filter((d) => d.tipo === "PLAN_TRABAJO")
        .slice(0, 1)
        .map((d) => (
          <span key={d.id} className="flex items-center gap-1">
            <button className="text-marca-600 underline" onClick={() => abrir(`/documentos/${d.id}/archivo`)}>
              Plan de trabajo
            </button>
            <Insignia color={d.estado === "APROBADO" ? "verde" : d.estado === "DEVUELTO" ? "rojo" : "ambar"}>{NOMBRE_ESTADO_DOCUMENTO[d.estado]}</Insignia>
          </span>
        ))}
      {(() => {
        const informes = p.practica?.documentos.filter((d) => d.tipo !== "PLAN_TRABAJO") ?? [];
        const pendientes = informes.filter((d) => d.estado === "EN_REVISION").length;
        if (!informes.length) return null;
        return (
          <span className="flex items-center gap-1 text-slate-600">
            Informes aprobados: {informes.filter((d) => d.estado === "APROBADO").length}
            {pendientes > 0 && <Insignia color="ambar">{pendientes} por revisar</Insignia>}
          </span>
        );
      })()}
      {error && <span className="text-red-700">{error}</span>}
    </div>
  );
}
