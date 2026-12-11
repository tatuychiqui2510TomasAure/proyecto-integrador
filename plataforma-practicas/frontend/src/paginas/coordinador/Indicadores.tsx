// HU-17 / RF-22: panel de indicadores del semestre (Ind-01 a Ind-04 de la propuesta),
// filtrable por periodo académico, programa y empresa.
import { useState, type ReactNode } from "react";
import { api, consulta, descargar } from "../../api";
import { Aviso, Boton, mensajeError, Selector, Tarjeta, Titulo, useDatos } from "../../componentes/ui";

export interface Indicadores {
  ind01: { valor: number | null; tramitados: number; esperados: number; meta: number };
  ind02: { valorDias: number | null; respondidas: number; sinRespuesta: number; lineaBaseDias: number; metaDias: number; reduccion: number | null };
  ind03: { empresasAprobadas: number; empresasConConvenio: number; empresasConOfertas: number; ofertasPublicadas: number; ofertasAbiertas: number; cupos: number };
  ind04: { valor: number | null; enPlazo: number; fueraDePlazo: number; pendientesEnPlazo: number; plazoDias: number; meta: number };
  resumen: { postulaciones: number; practicas: number; finalizadas: number; aprobadas: number; notaPromedio: number | null; porEstado: { estado: string; nombre: string; total: number }[] };
  porPrograma: Grupo[];
  porEmpresa: Grupo[];
}
interface Grupo {
  id: number;
  nombre: string;
  postulaciones: number;
  practicas: number;
  finalizadas: number;
  notaPromedio: number | null;
}
export interface OpcionesFiltro {
  periodos: string[];
  programas: { id: number; nombre: string }[];
  empresas: { id: number; razonSocial: string }[];
}

const num = (n: number | null, decimales = 1) => (n === null ? "—" : n.toLocaleString("es-CO", { maximumFractionDigits: decimales, minimumFractionDigits: 0 }));
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Menos de un día se muestra en horas para no redondear a "0 días". */
function duracion(dias: number | null): { valor: string; unidad?: string } {
  if (dias === null) return { valor: "—" };
  if (dias * 24 < 1) return { valor: num(Math.max(1, Math.round(dias * 1440)), 0), unidad: "min" };
  if (dias < 1) return { valor: num(dias * 24), unidad: "horas" };
  return { valor: num(dias), unidad: "días" };
}

/** Estado frente a la meta: siempre con icono y texto, nunca solo color. */
function EstadoMeta({ cumple }: { cumple: boolean | null }) {
  if (cumple === null) return <span className="text-xs text-slate-500">— Sin datos suficientes</span>;
  return cumple ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">✓ Cumple la meta</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">! Por debajo de la meta</span>
  );
}

function Indicador({ codigo, titulo, valor, unidad, meta, cumple, children, formula }: {
  codigo: string;
  titulo: string;
  valor: string;
  unidad?: string;
  meta?: string;
  cumple?: boolean | null;
  children: ReactNode;
  formula: string;
}) {
  return (
    <section className="flex flex-col rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-marca-600">{codigo}</p>
      <h2 className="text-sm font-medium text-slate-700">{titulo}</h2>
      <p className="mt-3 text-4xl font-semibold tabular-nums text-slate-900">
        {valor}
        {unidad && <span className="ml-1 text-base font-normal text-slate-500">{unidad}</span>}
      </p>
      {meta && <p className="mt-1 text-xs text-slate-500">Meta: {meta}</p>}
      {cumple !== undefined && (
        <div className="mt-2">
          <EstadoMeta cumple={cumple} />
        </div>
      )}
      <div className="mt-3 flex-1 text-xs text-slate-600">{children}</div>
      <details className="mt-3 text-xs text-slate-500">
        <summary className="cursor-pointer select-none text-marca-600">Cómo se calcula</summary>
        <p className="mt-1">{formula}</p>
      </details>
    </section>
  );
}

/** Barras horizontales de una sola serie (un solo tono); el valor va escrito al final de cada barra. */
function BarrasEstado({ datos }: { datos: { nombre: string; total: number }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.total));
  const total = datos.reduce((s, d) => s + d.total, 0);
  return (
    <div className="space-y-2" role="img" aria-label={`Postulaciones por estado: ${datos.map((d) => `${d.nombre} ${d.total}`).join(", ")}`}>
      {datos.map((d) => (
        <div key={d.nombre} className="group grid grid-cols-[10rem_1fr] items-center gap-3 text-sm" title={`${d.nombre}: ${d.total} (${total ? Math.round((d.total / total) * 100) : 0} %)`}>
          <span className="truncate text-slate-600">{d.nombre}</span>
          <span className="flex items-center gap-2">
            <span
              className="h-3 rounded-r bg-marca-600 transition-opacity group-hover:opacity-80"
              style={{ width: d.total ? `max(4px, ${(d.total / max) * 85}%)` : 0 }}
            />
            <span className="tabular-nums text-slate-700">{d.total}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function TablaGrupos({ titulo, filas }: { titulo: string; filas: Grupo[] }) {
  return (
    <Tarjeta titulo={titulo}>
      {filas.length === 0 ? (
        <p className="text-sm text-slate-500">Sin postulaciones con estos filtros.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-slate-500">
                <th className="py-2 pr-3 font-medium">Nombre</th>
                <th className="px-2 py-2 text-right font-medium">Postulaciones</th>
                <th className="px-2 py-2 text-right font-medium">Prácticas</th>
                <th className="px-2 py-2 text-right font-medium">Finalizadas</th>
                <th className="py-2 pl-2 text-right font-medium">Nota promedio</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((g) => (
                <tr key={g.id} className="border-b last:border-0">
                  <td className="py-2 pr-3">{g.nombre}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{g.postulaciones}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{g.practicas}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{g.finalizadas}</td>
                  <td className="py-2 pl-2 text-right tabular-nums">{num(g.notaPromedio, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Tarjeta>
  );
}

export function useFiltrosIndicadores() {
  const opciones = useDatos(() => api.get<OpcionesFiltro>("/reportes/filtros"));
  const [filtros, setFiltros] = useState({ periodo: "", programaId: "", empresaId: "" });
  return { opciones: opciones.datos, filtros, setFiltros };
}

export function BarraFiltros({ opciones, filtros, setFiltros, children }: ReturnType<typeof useFiltrosIndicadores> & { children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <label className="text-xs text-slate-600">
        Periodo
        <Selector value={filtros.periodo} onChange={(e) => setFiltros({ ...filtros, periodo: e.target.value })} className="mt-1 w-40">
          <option value="">Todos</option>
          {opciones?.periodos.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </Selector>
      </label>
      <label className="text-xs text-slate-600">
        Programa
        <Selector value={filtros.programaId} onChange={(e) => setFiltros({ ...filtros, programaId: e.target.value })} className="mt-1 w-56">
          <option value="">Todos los programas</option>
          {opciones?.programas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Selector>
      </label>
      <label className="text-xs text-slate-600">
        Empresa
        <Selector value={filtros.empresaId} onChange={(e) => setFiltros({ ...filtros, empresaId: e.target.value })} className="mt-1 w-56">
          <option value="">Todas las empresas</option>
          {opciones?.empresas.map((e) => (
            <option key={e.id} value={e.id}>
              {e.razonSocial}
            </option>
          ))}
        </Selector>
      </label>
      {children}
    </div>
  );
}

/** HU-18 / RF-23: descarga los mismos datos del panel, con los filtros aplicados. */
function Exportar({ filtros }: { filtros: Record<string, string> }) {
  const [descargando, setDescargando] = useState<"" | "xlsx" | "pdf">("");
  const [error, setError] = useState("");
  const bajar = async (formato: "xlsx" | "pdf") => {
    setError("");
    setDescargando(formato);
    try {
      await descargar(`/reportes/exportar${consulta({ ...filtros, formato })}`);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setDescargando("");
    }
  };
  return (
    <div className="ml-auto flex flex-wrap items-center gap-2">
      <Boton variante="secundario" onClick={() => bajar("xlsx")} disabled={descargando !== ""}>
        {descargando === "xlsx" ? "Generando…" : "Exportar a Excel"}
      </Boton>
      <Boton variante="secundario" onClick={() => bajar("pdf")} disabled={descargando !== ""}>
        {descargando === "pdf" ? "Generando…" : "Exportar a PDF"}
      </Boton>
      {error && <span className="w-full text-xs text-red-700">{error}</span>}
    </div>
  );
}

export function PanelIndicadores() {
  const f = useFiltrosIndicadores();
  const { filtros } = f;
  const { datos: d, error } = useDatos(() => api.get<Indicadores>(`/reportes/resumen${consulta(filtros)}`), [filtros.periodo, filtros.programaId, filtros.empresaId]);

  return (
    <>
      <Titulo sub="Indicadores Ind-01 a Ind-04 de la propuesta. Filtre por periodo académico, programa o empresa; la exportación lleva los mismos filtros.">
        Indicadores
      </Titulo>
      <BarraFiltros {...f}>
        <Exportar filtros={filtros} />
      </BarraFiltros>
      <Aviso>{error}</Aviso>
      {d && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Indicador
              codigo="Ind-01"
              titulo="Digitalización del proceso"
              valor={num(d.ind01.valor)}
              unidad={d.ind01.valor === null ? undefined : "%"}
              meta={`≥ ${d.ind01.meta} %`}
              cumple={d.ind01.valor === null ? null : d.ind01.valor >= d.ind01.meta}
              formula="Formatos tramitados en la plataforma (plan de trabajo, informes de avance y final aprobados, y las dos evaluaciones) sobre los que cada práctica debería tener según la etapa a la que llegó."
            >
              {d.ind01.tramitados} de {d.ind01.esperados} formatos esperados.
            </Indicador>
            <Indicador
              codigo="Ind-02"
              titulo="Tiempo de respuesta a una postulación"
              {...duracion(d.ind02.valorDias)}
              meta={`≤ ${num(d.ind02.metaDias)} días (60 % menos que los ${d.ind02.lineaBaseDias} del proceso manual)`}
              cumple={d.ind02.valorDias === null ? null : d.ind02.valorDias <= d.ind02.metaDias}
              formula={`Promedio de días entre la postulación y el primer cambio de estado hecho por coordinación o la empresa. La línea base de ${d.ind02.lineaBaseDias} días es el punto medio de los 5 a 15 días hábiles estimados en la propuesta.`}
            >
              {plural(d.ind02.respondidas, "postulación respondida", "postulaciones respondidas")}
              {d.ind02.reduccion !== null && `, ${num(d.ind02.reduccion)} % menos que el proceso manual`}.{" "}
              {d.ind02.sinRespuesta === 0 ? "Ninguna espera respuesta." : `${plural(d.ind02.sinRespuesta, "espera", "esperan")} respuesta.`}
            </Indicador>
            <Indicador
              codigo="Ind-03"
              titulo="Cobertura de empresas y ofertas"
              valor={String(d.ind03.ofertasPublicadas)}
              unidad={d.ind03.ofertasPublicadas === 1 ? "oferta" : "ofertas"}
              formula="Empresas con registro validado, cuántas tienen convenio vigente hoy y cuántas publicaron ofertas en el periodo, con el total de ofertas y cupos."
            >
              {plural(d.ind03.empresasAprobadas, "empresa validada", "empresas validadas")}: {d.ind03.empresasConConvenio} con convenio vigente y{" "}
              {d.ind03.empresasConOfertas} con ofertas. {plural(d.ind03.ofertasAbiertas, "oferta abierta", "ofertas abiertas")} y{" "}
              {plural(d.ind03.cupos, "cupo", "cupos")} en total.
            </Indicador>
            <Indicador
              codigo="Ind-04"
              titulo="Cumplimiento de evaluaciones"
              valor={num(d.ind04.valor)}
              unidad={d.ind04.valor === null ? undefined : "%"}
              meta={`≥ ${d.ind04.meta} % en ${d.ind04.plazoDias} días`}
              cumple={d.ind04.valor === null ? null : d.ind04.valor >= d.ind04.meta}
              formula={`Rúbricas de la empresa registradas dentro de los ${d.ind04.plazoDias} días siguientes a que la práctica pasó a evaluación, sobre las que ya debían estar. Las que siguen dentro del plazo no cuentan todavía.`}
            >
              {d.ind04.enPlazo} a tiempo, {d.ind04.fueraDePlazo} fuera de plazo y {d.ind04.pendientesEnPlazo} aún dentro del plazo.
            </Indicador>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Tarjeta titulo="Postulaciones por estado" className="lg:col-span-2">
              <BarrasEstado datos={d.resumen.porEstado} />
            </Tarjeta>
            <Tarjeta titulo="Resumen">
              <dl className="grid grid-cols-2 gap-y-3 text-sm">
                <dt className="text-slate-500">Postulaciones</dt>
                <dd className="text-right font-medium tabular-nums">{d.resumen.postulaciones}</dd>
                <dt className="text-slate-500">Prácticas asignadas</dt>
                <dd className="text-right font-medium tabular-nums">{d.resumen.practicas}</dd>
                <dt className="text-slate-500">Finalizadas</dt>
                <dd className="text-right font-medium tabular-nums">{d.resumen.finalizadas}</dd>
                <dt className="text-slate-500">Aprobadas</dt>
                <dd className="text-right font-medium tabular-nums">{d.resumen.aprobadas}</dd>
                <dt className="text-slate-500">Nota promedio</dt>
                <dd className="text-right font-medium tabular-nums">{num(d.resumen.notaPromedio, 2)}</dd>
              </dl>
            </Tarjeta>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <TablaGrupos titulo="Por programa" filas={d.porPrograma} />
            <TablaGrupos titulo="Por empresa" filas={d.porEmpresa} />
          </div>
        </div>
      )}
    </>
  );
}
