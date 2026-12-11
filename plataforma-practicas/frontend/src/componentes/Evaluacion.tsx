// HU-16: rúbricas de evaluación (empresa y coordinación), nota final (RN-08) y paz y salvo (RF-21).
import { useState } from "react";
import { abrirPdf, api } from "../api";
import { fechaHora, type Evaluacion, type Postulacion, type Rol, type Rubricas, type TipoEvaluacion } from "../tipos";
import { AreaTexto, Aviso, Boton, Campo, Insignia, mensajeError, useDatos } from "./ui";

const TIPO_POR_ROL: Partial<Record<Rol, TipoEvaluacion>> = { EMPRESA: "EMPRESA", COORDINADOR: "COORDINACION" };
const coma = (n: number | string) => Number(n).toFixed(2).replace(".", ",");

type Props = { p: Postulacion; rol: Rol; alCambiar: () => void };

/** Solo se muestra cuando la práctica está En evaluación o Finalizada. */
export function SeccionEvaluacion(props: Props) {
  if (!props.p.practica || !["EN_EVALUACION", "FINALIZADA"].includes(props.p.estado)) return null;
  return <Seccion {...props} />;
}

function Seccion({ p, rol, alCambiar }: Props) {
  const { datos: r } = useDatos(() => api.get<Rubricas>("/evaluaciones/rubricas"));
  if (!p.practica || !r) return null;

  const evaluaciones = p.practica.evaluaciones;
  const mia = TIPO_POR_ROL[rol];
  const debeEvaluar = p.estado === "EN_EVALUACION" && mia && !evaluaciones.some((e) => e.tipo === mia);
  const nota = p.practica.notaFinal;
  const notaPrevia =
    evaluaciones.length === 2 ? evaluaciones.reduce((s, e) => s + Number(e.nota) * r.pesos[e.tipo], 0) : null;

  return (
    <div className="space-y-3 rounded-md bg-slate-50 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">Evaluación de la práctica</p>
        {nota !== null && (
          <Insignia color={Number(nota) >= r.notaAprobatoria ? "verde" : "rojo"}>
            Nota final {coma(nota)} · {Number(nota) >= r.notaAprobatoria ? "Aprobada" : "No aprobada"}
          </Insignia>
        )}
      </div>

      {rol === "ESTUDIANTE" && p.estado === "EN_EVALUACION" && (
        <p className="text-slate-600">El tutor de la empresa y coordinación están evaluando su práctica. Verá su nota cuando la práctica finalice.</p>
      )}

      {(["EMPRESA", "COORDINACION"] as TipoEvaluacion[]).map((t) => {
        const e = evaluaciones.find((x) => x.tipo === t);
        if (e) return <TarjetaEvaluacion key={t} e={e} r={r} />;
        if (rol === "ESTUDIANTE") return null;
        return (
          <p key={t} className="text-slate-500">
            {r.rubricas[t].titulo} ({r.rubricas[t].quien}): pendiente.
          </p>
        );
      })}

      {rol === "COORDINADOR" && p.estado === "EN_EVALUACION" && (
        <Aviso tipo="info">
          {notaPrevia !== null
            ? `Con las dos evaluaciones la nota final será ${coma(notaPrevia)} (${r.pesos.EMPRESA * 100} % empresa y ${r.pesos.COORDINACION * 100} % coordinación). Use "Finalizar" para consolidarla.`
            : "La nota final se consolida cuando estén las dos evaluaciones (RN-08)."}
        </Aviso>
      )}

      {debeEvaluar && <FormularioRubrica practicaId={p.practica.id} tipo={mia} r={r} alGuardar={alCambiar} />}

      {p.estado === "FINALIZADA" && p.practica.pazYSalvoCodigo && <DescargarPazYSalvo practicaId={p.practica.id} />}
      {p.estado === "FINALIZADA" && nota !== null && !p.practica.pazYSalvoCodigo && (
        <p className="text-xs text-slate-600">No se expide paz y salvo porque la nota final es menor a {coma(r.notaAprobatoria)}.</p>
      )}
    </div>
  );
}

function TarjetaEvaluacion({ e, r }: { e: Evaluacion; r: Rubricas }) {
  const [ver, setVer] = useState(false);
  const rubrica = r.rubricas[e.tipo];
  return (
    <div className="rounded-md border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <span className="font-medium">{rubrica.titulo}</span> · {e.evaluador.nombre}
        </p>
        <span className="flex items-center gap-2">
          <strong>{coma(e.nota)}</strong>
          <button className="text-xs text-marca-600 underline" onClick={() => setVer(!ver)}>
            {ver ? "Ocultar detalle" : "Ver detalle"}
          </button>
        </span>
      </div>
      <p className="text-xs text-slate-500">Registrada el {fechaHora(e.creadoEn)}</p>
      {ver && (
        <div className="mt-2 space-y-2">
          <ul className="space-y-1">
            {rubrica.criterios.map((c) => (
              <li key={c.clave} className="flex justify-between gap-3 text-xs">
                <span>{c.nombre}</span>
                <span className="font-medium">{coma(e.criterios[c.clave] ?? 0).slice(0, -1)}</span>
              </li>
            ))}
          </ul>
          {e.fortalezas && <p className="text-xs"><span className="font-medium">Fortalezas:</span> {e.fortalezas}</p>}
          {e.aspectosMejorar && <p className="text-xs"><span className="font-medium">Aspectos por mejorar:</span> {e.aspectosMejorar}</p>}
        </div>
      )}
    </div>
  );
}

function FormularioRubrica({ practicaId, tipo, r, alGuardar }: { practicaId: number; tipo: TipoEvaluacion; r: Rubricas; alGuardar: () => void }) {
  const rubrica = r.rubricas[tipo];
  const [notas, setNotas] = useState<Record<string, string>>({});
  const [fortalezas, setFortalezas] = useState("");
  const [aspectos, setAspectos] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const valores = rubrica.criterios.map((c) => (notas[c.clave] ? Number(notas[c.clave].replace(",", ".")) : NaN));
  const promedio = valores.every((v) => !Number.isNaN(v)) ? valores.reduce((s, v) => s + v, 0) / valores.length : null;

  return (
    <form
      className="space-y-3 rounded-md border border-marca-100 bg-white p-3"
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (!window.confirm("La evaluación no se puede modificar después de enviarla. ¿Desea enviarla?")) return;
        setError("");
        setEnviando(true);
        try {
          const criterios = Object.fromEntries(rubrica.criterios.map((c) => [c.clave, Number(notas[c.clave].replace(",", "."))]));
          await api.post(`/practicas/${practicaId}/evaluaciones`, { criterios, fortalezas: fortalezas || undefined, aspectosMejorar: aspectos || undefined });
          alGuardar();
        } catch (e) {
          setError(mensajeError(e));
        } finally {
          setEnviando(false);
        }
      }}
    >
      <div>
        <p className="font-medium">{rubrica.titulo}</p>
        <p className="text-xs text-slate-500">Califique cada criterio de 0,0 a 5,0 (una cifra decimal). La nota de la rúbrica es el promedio.</p>
      </div>
      <div className="space-y-2">
        {rubrica.criterios.map((c) => (
          <label key={c.clave} className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-medium">{c.nombre}</span>
              <span className="block text-xs text-slate-500">{c.descripcion}</span>
            </span>
            <input
              type="number"
              min={0}
              max={5}
              step={0.1}
              required
              inputMode="decimal"
              aria-label={c.nombre}
              value={notas[c.clave] ?? ""}
              onChange={(e) => setNotas({ ...notas, [c.clave]: e.target.value })}
              className="w-20 shrink-0 rounded-md border border-slate-300 px-2 py-1.5 text-right text-sm focus:border-marca-600 focus:outline-none focus:ring-2 focus:ring-marca-100"
            />
          </label>
        ))}
      </div>
      <Campo etiqueta="Fortalezas (opcional)">
        <AreaTexto value={fortalezas} onChange={(e) => setFortalezas(e.target.value)} maxLength={1000} />
      </Campo>
      <Campo etiqueta="Aspectos por mejorar (opcional)">
        <AreaTexto value={aspectos} onChange={(e) => setAspectos(e.target.value)} maxLength={1000} />
      </Campo>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          Nota de la rúbrica: <strong>{promedio === null ? "—" : coma(promedio)}</strong>
        </p>
        <Boton type="submit" disabled={enviando}>
          Enviar evaluación
        </Boton>
      </div>
      <Aviso>{error}</Aviso>
    </form>
  );
}

function DescargarPazYSalvo({ practicaId }: { practicaId: number }) {
  const [error, setError] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Boton variante="exito" onClick={() => abrirPdf(`/practicas/${practicaId}/paz-y-salvo`).catch((e) => setError(mensajeError(e)))}>
        Descargar paz y salvo
      </Boton>
      <Aviso>{error}</Aviso>
    </div>
  );
}
