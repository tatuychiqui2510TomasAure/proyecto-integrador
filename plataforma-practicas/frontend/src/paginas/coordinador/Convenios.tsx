// HU-07: registro de convenios con soporte PDF y alerta de vencimiento a 30 días.
import { useState } from "react";
import { abrirPdf, api, consulta } from "../../api";
import { Aviso, Boton, Campo, Entrada, Insignia, Modal, mensajeError, Selector, SelectorArchivo, Tarjeta, Titulo, useDatos, Vacio } from "../../componentes/ui";
import { useSesion } from "../../sesion";
import { fechaDia, type Convenio, type Empresa } from "../../tipos";

const VIGENCIA = {
  VIGENTE: { texto: "Vigente", color: "verde" },
  POR_VENCER: { texto: "Por vencer", color: "ambar" },
  VENCIDO: { texto: "Vencido", color: "rojo" },
  FUTURO: { texto: "Aún no inicia", color: "gris" },
} as const;

/** Tabla de convenios; la usan coordinación (con acciones) y la empresa (solo lectura). */
export function TablaConvenios({ convenios, alRenovar }: { convenios: Convenio[]; alRenovar?: (c: Convenio) => void }) {
  const [error, setError] = useState("");
  if (convenios.length === 0) return <Vacio>No hay convenios registrados.</Vacio>;
  return (
    <div className="overflow-x-auto">
      <Aviso>{error}</Aviso>
      <table className="w-full text-left text-sm">
        <thead className="border-b text-xs uppercase text-slate-500">
          <tr>
            <th className="py-2">Número</th>
            <th>Empresa</th>
            <th>Inicio</th>
            <th>Fin</th>
            <th>Vigencia</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {convenios.map((c) => (
            <tr key={c.id} className="border-b last:border-0">
              <td className="py-2 font-medium">{c.numero}</td>
              <td>{c.empresa.razonSocial}</td>
              <td>{fechaDia(c.fechaInicio)}</td>
              <td>{fechaDia(c.fechaFin)}</td>
              <td>
                <Insignia color={VIGENCIA[c.vigencia].color}>{VIGENCIA[c.vigencia].texto}</Insignia>
                {c.vigencia === "POR_VENCER" && <span className="ml-1 text-xs text-amber-700">{c.diasParaVencer} días</span>}
              </td>
              <td className="space-x-2 text-right">
                <button className="text-marca-600 underline" onClick={() => abrirPdf(`/convenios/${c.id}/soporte`).catch((e) => setError(mensajeError(e)))}>
                  Soporte
                </button>
                {alRenovar && (
                  <button className="text-marca-600 underline" onClick={() => alRenovar(c)}>
                    Renovar
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Convenios() {
  const { usuario } = useSesion();
  const [vigencia, setVigencia] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const [renovando, setRenovando] = useState<Convenio | null>(null);
  const { datos, recargar, error } = useDatos(() => api.get<Convenio[]>(`/convenios${consulta({ vigencia })}`), [vigencia]);
  const porVencer = datos?.filter((c) => c.vigencia === "POR_VENCER").length ?? 0;

  return (
    <>
      <Titulo sub="Treinta días antes del vencimiento se avisa por correo a coordinación y a la empresa.">Convenios</Titulo>
      {porVencer > 0 && !vigencia && (
        <div className="mb-4">
          <Aviso tipo="info">Hay {porVencer} convenio(s) por vencer en los próximos 30 días.</Aviso>
        </div>
      )}
      <Tarjeta
        titulo={
          <Selector value={vigencia} onChange={(e) => setVigencia(e.target.value)} className="w-48">
            <option value="">Todos</option>
            <option value="VIGENTE">Vigentes</option>
            <option value="POR_VENCER">Por vencer</option>
            <option value="VENCIDO">Vencidos</option>
          </Selector>
        }
        acciones={usuario?.rol === "COORDINADOR" && <Boton onClick={() => setNuevo(true)}>Registrar convenio</Boton>}
      >
        <Aviso>{error}</Aviso>
        {datos && <TablaConvenios convenios={datos} alRenovar={setRenovando} />}
      </Tarjeta>
      <FormularioConvenio abierto={nuevo} alCerrar={() => setNuevo(false)} alGuardar={recargar} />
      <FormularioConvenio abierto={!!renovando} convenio={renovando} alCerrar={() => setRenovando(null)} alGuardar={recargar} />
    </>
  );
}

function FormularioConvenio({ abierto, convenio, alCerrar, alGuardar }: { abierto: boolean; convenio?: Convenio | null; alCerrar: () => void; alGuardar: () => void }) {
  const empresas = useDatos(() => api.get<Empresa[]>("/empresas?estado=APROBADA"));
  const [error, setError] = useState("");

  return (
    <Modal titulo={convenio ? `Renovar convenio ${convenio.numero}` : "Registrar convenio"} abierto={abierto} alCerrar={alCerrar}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const datos = new FormData(e.currentTarget);
          // En la renovación el soporte es opcional.
          if (convenio && !(datos.get("soporte") as File)?.size) datos.delete("soporte");
          try {
            if (convenio) await api.patch(`/convenios/${convenio.id}`, datos);
            else await api.post("/convenios", datos);
            alGuardar();
            alCerrar();
          } catch (err) {
            setError(mensajeError(err));
          }
        }}
      >
        {!convenio && (
          <>
            <div className="sm:col-span-2">
              <Campo etiqueta="Empresa (solo aprobadas)">
                <Selector name="empresaId" required>
                  <option value="">Seleccione…</option>
                  {empresas.datos?.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.razonSocial} · NIT {x.nit}
                    </option>
                  ))}
                </Selector>
              </Campo>
            </div>
            <div className="sm:col-span-2">
              <Campo etiqueta="Número del convenio">
                <Entrada name="numero" required placeholder="CONV-2026-001" />
              </Campo>
            </div>
          </>
        )}
        <Campo etiqueta="Fecha de inicio">
          <Entrada type="date" name="fechaInicio" required={!convenio} defaultValue={convenio?.fechaInicio.slice(0, 10)} />
        </Campo>
        <Campo etiqueta="Fecha de fin">
          <Entrada type="date" name="fechaFin" required defaultValue={convenio?.fechaFin.slice(0, 10)} />
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Documento soporte" ayuda={`Solo PDF de hasta 5 MB${convenio ? ". Opcional al renovar." : "."}`}>
            <SelectorArchivo name="soporte" accept="application/pdf" required={!convenio} />
          </Campo>
        </div>
        <div className="space-y-3 sm:col-span-2">
          <Aviso>{error}</Aviso>
          <div className="flex justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton type="submit">Guardar</Boton>
          </div>
        </div>
      </form>
    </Modal>
  );
}
