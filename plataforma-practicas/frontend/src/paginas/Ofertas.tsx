// HU-08 y HU-09: la empresa publica, edita y cierra sus ofertas; coordinación las consulta todas.
import { useState } from "react";
import { api, consulta } from "../api";
import { Aviso, AreaTexto, Boton, Campo, Entrada, Insignia, Modal, mensajeError, Selector, Tarjeta, Titulo, useDatos, Vacio } from "../componentes/ui";
import { useSesion } from "../sesion";
import { diaLocal, fecha, NOMBRE_MODALIDAD, type Oferta, type Programa } from "../tipos";

export function TarjetaOferta({ o, children }: { o: Oferta; children?: React.ReactNode }) {
  return (
    <article className="flex flex-col rounded-md border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{o.titulo}</h3>
          <p className="text-sm text-slate-600">{o.empresa.razonSocial}</p>
        </div>
        <Insignia color={o.estado === "ABIERTA" ? "verde" : "gris"}>{o.estado === "ABIERTA" ? "Abierta" : "Cerrada"}</Insignia>
      </div>
      <p className="mt-2 line-clamp-3 text-sm text-slate-700">{o.descripcion}</p>
      <div className="mt-3 flex flex-wrap gap-1">
        <Insignia color="azul">{NOMBRE_MODALIDAD[o.modalidad]}</Insignia>
        <Insignia>{o.ciudad}</Insignia>
        {o.programas.map((p) => (
          <Insignia key={p.id}>{p.nombre}</Insignia>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Cierra el {fecha(o.fechaLimite)} · {o.cuposDisponibles} de {o.cupos} cupos libres · {o._count.postulaciones} postulación(es)
      </p>
      {children && <div className="mt-4 flex flex-wrap gap-2">{children}</div>}
    </article>
  );
}

export function Ofertas() {
  const { usuario } = useSesion();
  const esEmpresa = usuario?.rol === "EMPRESA";
  const [estado, setEstado] = useState("");
  const [editando, setEditando] = useState<Oferta | "nueva" | null>(null);
  const [error, setError] = useState("");
  const { datos, recargar, error: errorCarga } = useDatos(() => api.get<Oferta[]>(`/ofertas${consulta({ estado })}`), [estado]);
  const puedePublicar = !esEmpresa || usuario?.empresa?.estado === "APROBADA";

  const cerrar = async (o: Oferta) => {
    if (!confirm(`¿Cerrar la oferta "${o.titulo}"? Ya no recibirá postulaciones.`)) return;
    try {
      await api.patch(`/ofertas/${o.id}/cerrar`);
      recargar();
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  return (
    <>
      <Titulo sub={esEmpresa ? "Solo las empresas aprobadas y con convenio vigente pueden publicar." : "Ofertas publicadas por todas las empresas."}>
        {esEmpresa ? "Mis ofertas" : "Ofertas"}
      </Titulo>
      {esEmpresa && usuario?.empresa?.estado !== "APROBADA" && (
        <div className="mb-4">
          <Aviso tipo="info">Su empresa está {usuario?.empresa?.estado.toLowerCase()}. Podrá publicar ofertas cuando coordinación apruebe el registro.</Aviso>
        </div>
      )}
      <Tarjeta
        titulo={
          <Selector value={estado} onChange={(e) => setEstado(e.target.value)} className="w-40">
            <option value="">Todas</option>
            <option value="ABIERTA">Abiertas</option>
            <option value="CERRADA">Cerradas</option>
          </Selector>
        }
        acciones={
          esEmpresa && (
            <Boton disabled={!puedePublicar} onClick={() => setEditando("nueva")}>
              Publicar oferta
            </Boton>
          )
        }
      >
        <Aviso>{error || errorCarga}</Aviso>
        {datos?.length === 0 && <Vacio>No hay ofertas.</Vacio>}
        <div className="grid gap-4 md:grid-cols-2">
          {datos?.map((o) => (
            <TarjetaOferta key={o.id} o={o}>
              {o.estado === "ABIERTA" && esEmpresa && (
                <Boton variante="secundario" onClick={() => setEditando(o)}>
                  Editar
                </Boton>
              )}
              {o.estado === "ABIERTA" && (
                <Boton variante="peligro" onClick={() => cerrar(o)}>
                  Cerrar oferta
                </Boton>
              )}
            </TarjetaOferta>
          ))}
        </div>
      </Tarjeta>
      {editando && <FormularioOferta oferta={editando === "nueva" ? null : editando} alCerrar={() => setEditando(null)} alGuardar={recargar} />}
    </>
  );
}

function FormularioOferta({ oferta, alCerrar, alGuardar }: { oferta: Oferta | null; alCerrar: () => void; alGuardar: () => void }) {
  const programas = useDatos(() => api.get<Programa[]>("/programas"));
  const [seleccion, setSeleccion] = useState<number[]>(oferta?.programas.map((p) => p.id) ?? []);
  const [error, setError] = useState("");

  return (
    <Modal titulo={oferta ? "Editar oferta" : "Publicar oferta"} abierto alCerrar={alCerrar}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
          const cuerpo = { ...f, cupos: Number(f.cupos), fechaLimite: new Date(`${f.fechaLimite}T23:59:00`).toISOString(), programaIds: seleccion };
          try {
            if (oferta) await api.patch(`/ofertas/${oferta.id}`, cuerpo);
            else await api.post("/ofertas", cuerpo);
            alGuardar();
            alCerrar();
          } catch (err) {
            setError(mensajeError(err));
          }
        }}
      >
        <div className="sm:col-span-2">
          <Campo etiqueta="Título">
            <Entrada name="titulo" required minLength={5} defaultValue={oferta?.titulo} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Descripción de las actividades">
            <AreaTexto name="descripcion" required minLength={20} defaultValue={oferta?.descripcion} />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo etiqueta="Perfil requerido">
            <AreaTexto name="perfil" required minLength={10} defaultValue={oferta?.perfil} />
          </Campo>
        </div>
        <Campo etiqueta="Modalidad">
          <Selector name="modalidad" defaultValue={oferta?.modalidad ?? "PRESENCIAL"}>
            <option value="PRESENCIAL">Presencial</option>
            <option value="REMOTA">Remota</option>
            <option value="HIBRIDA">Híbrida</option>
          </Selector>
        </Campo>
        <Campo etiqueta="Ciudad">
          <Entrada name="ciudad" required defaultValue={oferta?.ciudad} />
        </Campo>
        <Campo etiqueta="Cupos">
          <Entrada type="number" name="cupos" min={1} max={50} required defaultValue={oferta?.cupos ?? 1} />
        </Campo>
        <Campo etiqueta="Fecha límite para postularse">
          <Entrada type="date" name="fechaLimite" required defaultValue={oferta ? diaLocal(oferta.fechaLimite) : undefined} />
        </Campo>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-sm font-medium text-slate-700">Programas a los que va dirigida</legend>
          <div className="flex flex-wrap gap-3">
            {programas.datos?.map((p) => (
              <label key={p.id} className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={seleccion.includes(p.id)}
                  onChange={(e) => setSeleccion(e.target.checked ? [...seleccion, p.id] : seleccion.filter((x) => x !== p.id))}
                />
                {p.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-3 sm:col-span-2">
          <Aviso>{error}</Aviso>
          <div className="flex justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton type="submit" disabled={seleccion.length === 0}>
              {oferta ? "Guardar cambios" : "Publicar"}
            </Boton>
          </div>
        </div>
      </form>
    </Modal>
  );
}
