// HU-14: documentos de seguimiento de una práctica (plan de trabajo, informes de avance e
// informe final). El estudiante los carga, coordinación los aprueba o devuelve y la empresa
// los consulta. Las reglas de carga replican las del backend para mostrar solo lo permitido.
import { useState } from "react";
import { abrirPdf, api } from "../api";
import { fechaHora, NOMBRE_ESTADO_DOCUMENTO, type Documento, type Postulacion } from "../tipos";
import { Aviso, Boton, DialogoCausa, Insignia, mensajeError, Selector, SelectorArchivo } from "./ui";

type Tipo = Documento["tipo"];

const NOMBRE_TIPO: Record<Tipo, string> = {
  PLAN_TRABAJO: "Plan de trabajo",
  INFORME_AVANCE: "Informe de avance",
  INFORME_FINAL: "Informe final",
};

const colorDocumento = (d: Documento) => (d.estado === "APROBADO" ? "verde" : d.estado === "DEVUELTO" ? "rojo" : "ambar");

/** Los tipos que el estudiante puede cargar ahora, con el mismo criterio del servidor. */
function tiposPermitidos(p: Postulacion): Tipo[] {
  const docs = p.practica?.documentos ?? [];
  const vigentes = docs.filter((d) => d.estado !== "DEVUELTO");
  if (p.estado === "ACEPTADO") return vigentes.some((d) => d.tipo === "PLAN_TRABAJO") ? [] : ["PLAN_TRABAJO"];
  if (p.estado !== "EN_EJECUCION") return [];
  if (vigentes.some((d) => d.tipo === "INFORME_FINAL")) return [];
  if (docs.some((d) => d.tipo === "INFORME_AVANCE" && d.estado === "EN_REVISION")) return [];
  return ["INFORME_AVANCE", "INFORME_FINAL"];
}

/** Ordena del más antiguo al más reciente y numera los informes de avance (1, 2, ...). */
function conEtiquetas(documentos: Documento[]) {
  let aprobados = 0;
  return [...documentos]
    .sort((a, b) => a.subidoEn.localeCompare(b.subidoEn))
    .map((d) => {
      let etiqueta = NOMBRE_TIPO[d.tipo];
      if (d.tipo === "INFORME_AVANCE") {
        etiqueta += ` ${aprobados + 1}`;
        if (d.estado === "APROBADO") aprobados++;
      }
      return { ...d, etiqueta };
    });
}

export function DocumentosPractica({ p, rol, alCambiar }: { p: Postulacion; rol: "ESTUDIANTE" | "EMPRESA" | "COORDINADOR"; alCambiar: () => void }) {
  const [error, setError] = useState("");
  const [devolviendo, setDevolviendo] = useState<number | null>(null);
  const permitidos = rol === "ESTUDIANTE" ? tiposPermitidos(p) : [];
  const [tipo, setTipo] = useState<Tipo | "">("");
  const tipoElegido = permitidos.includes(tipo as Tipo) ? (tipo as Tipo) : permitidos[0];
  const lista = conEtiquetas(p.practica?.documentos ?? []);

  const revisar = async (id: number, estado: "APROBADO" | "DEVUELTO", observaciones?: string) => {
    setError("");
    try {
      await api.patch(`/documentos/${id}`, { estado, observaciones });
      alCambiar();
    } catch (e) {
      setError(mensajeError(e));
      throw e;
    }
  };

  const enRevision = p.practica?.documentos.some((d) => d.estado === "EN_REVISION");
  const ayudaEstudiante =
    p.estado === "ACEPTADO"
      ? "Coordinación autoriza el inicio de la práctica cuando el plan de trabajo esté aprobado."
      : p.estado === "EN_EJECUCION"
        ? enRevision
          ? "Coordinación está revisando su último documento. Podrá cargar el siguiente cuando lo apruebe o lo devuelva."
          : "Cargue sus informes de avance a medida que avanza la práctica. El informe final cierra la etapa de ejecución."
        : null;

  return (
    <div className="space-y-3 rounded-md bg-slate-50 p-3 text-sm">
      <p className="font-medium">Seguimiento de la práctica</p>
      {rol === "ESTUDIANTE" && ayudaEstudiante && <p className="text-slate-600">{ayudaEstudiante}</p>}
      {lista.length === 0 && <p className="text-slate-500">{rol === "ESTUDIANTE" ? "Aún no ha cargado documentos." : "El estudiante aún no ha cargado documentos."}</p>}

      {lista.length > 0 && (
        <ul className="divide-y divide-slate-200">
          {lista.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="flex flex-wrap items-center gap-2">
                  <button className="font-medium text-marca-600 underline" onClick={() => abrirPdf(`/documentos/${d.id}/archivo`).catch((e) => setError(mensajeError(e)))}>
                    {d.etiqueta}
                  </button>
                  <Insignia color={colorDocumento(d)}>{NOMBRE_ESTADO_DOCUMENTO[d.estado]}</Insignia>
                </p>
                <p className="text-xs text-slate-500">Cargado el {fechaHora(d.subidoEn)}</p>
                {d.observaciones && <p className={`text-xs ${d.estado === "DEVUELTO" ? "text-red-700" : "text-slate-600"}`}>Observaciones: {d.observaciones}</p>}
              </div>
              {rol === "COORDINADOR" && d.estado === "EN_REVISION" && (
                <span className="flex gap-2">
                  <Boton variante="exito" onClick={() => revisar(d.id, "APROBADO").catch(() => undefined)}>
                    Aprobar
                  </Boton>
                  <Boton variante="peligro" onClick={() => setDevolviendo(d.id)}>
                    Devolver
                  </Boton>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {permitidos.length > 0 && p.practica && (
        <form
          className="flex flex-wrap items-end gap-2 border-t border-slate-200 pt-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            const form = e.currentTarget;
            const f = new FormData(form);
            f.set("tipo", tipoElegido);
            try {
              await api.post(`/practicas/${p.practica!.id}/documentos`, f);
              form.reset();
              setTipo("");
              alCambiar();
            } catch (err) {
              setError(mensajeError(err));
            }
          }}
        >
          {permitidos.length > 1 && (
            <div className="w-48">
              <Selector aria-label="Tipo de documento" value={tipoElegido} onChange={(e) => setTipo(e.target.value as Tipo)}>
                {permitidos.map((t) => (
                  <option key={t} value={t}>
                    {NOMBRE_TIPO[t]}
                  </option>
                ))}
              </Selector>
            </div>
          )}
          <SelectorArchivo name="archivo" accept="application/pdf" required className="w-72 max-w-full" aria-label="Archivo PDF" />
          <Boton type="submit">Enviar {NOMBRE_TIPO[tipoElegido].toLowerCase()}</Boton>
          <span className="w-full text-xs text-slate-500">Solo PDF de hasta 5 MB.</span>
        </form>
      )}
      <Aviso>{error}</Aviso>

      <DialogoCausa
        titulo="Devolver documento"
        etiqueta="Observaciones para el estudiante"
        abierto={devolviendo !== null}
        alCerrar={() => setDevolviendo(null)}
        alConfirmar={(obs) => revisar(devolviendo!, "DEVUELTO", obs)}
      />
    </div>
  );
}
