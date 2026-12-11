// HU-06: coordinación aprueba o rechaza las solicitudes de registro de empresas.
import { useState } from "react";
import { api, consulta } from "../../api";
import { Aviso, Boton, DialogoCausa, Insignia, mensajeError, Selector, Tarjeta, Titulo, useDatos, Vacio } from "../../componentes/ui";
import { fecha, fechaDia, type Empresa, type EstadoRegistro } from "../../tipos";

const color: Record<EstadoRegistro, "ambar" | "verde" | "rojo"> = { PENDIENTE: "ambar", APROBADA: "verde", RECHAZADA: "rojo" };

export function Empresas() {
  const [estado, setEstado] = useState<string>("PENDIENTE");
  const [rechazando, setRechazando] = useState<Empresa | null>(null);
  const [error, setError] = useState("");
  const { datos, recargar, error: errorCarga } = useDatos(() => api.get<Empresa[]>(`/empresas${consulta({ estado })}`), [estado]);

  const aprobar = async (e: Empresa) => {
    try {
      await api.patch(`/empresas/${e.id}/estado`, { estado: "APROBADA" });
      recargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  return (
    <>
      <Titulo sub="Al aprobar o rechazar, la empresa recibe un correo. El rechazo exige una causa.">Empresas</Titulo>
      <Tarjeta
        titulo={
          <Selector value={estado} onChange={(e) => setEstado(e.target.value)} className="w-48">
            <option value="PENDIENTE">Pendientes</option>
            <option value="APROBADA">Aprobadas</option>
            <option value="RECHAZADA">Rechazadas</option>
            <option value="">Todas</option>
          </Selector>
        }
      >
        <Aviso>{error || errorCarga}</Aviso>
        {datos?.length === 0 && <Vacio>No hay empresas en este estado.</Vacio>}
        <div className="grid gap-4 md:grid-cols-2">
          {datos?.map((e) => (
            <article key={e.id} className="rounded-md border border-slate-200 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{e.razonSocial}</h3>
                  <p className="text-xs text-slate-500">
                    NIT {e.nit} · {e.sector.toLowerCase()} · solicitada el {fecha(e.creadoEn)}
                  </p>
                </div>
                <Insignia color={color[e.estado]}>{e.estado.toLowerCase()}</Insignia>
              </div>
              <dl className="mt-3 space-y-1 text-sm text-slate-700">
                <div>{e.direccion} · {e.telefono}</div>
                {e.usuarios.map((u) => (
                  <div key={u.usuario.correo}>
                    {u.usuario.nombre} ({u.cargo}) · {u.usuario.correo}
                  </div>
                ))}
                <div className="text-xs text-slate-500">
                  {e.convenios[0] ? `Último convenio: ${e.convenios[0].numero}, vence ${fechaDia(e.convenios[0].fechaFin)}` : "Sin convenios registrados"}
                </div>
                {e.causaRechazo && <div className="text-xs text-red-700">Causa del rechazo: {e.causaRechazo}</div>}
              </dl>
              {e.estado !== "APROBADA" && (
                <div className="mt-4 flex gap-2">
                  <Boton variante="exito" onClick={() => aprobar(e)}>
                    Aprobar
                  </Boton>
                  {e.estado === "PENDIENTE" && (
                    <Boton variante="peligro" onClick={() => setRechazando(e)}>
                      Rechazar
                    </Boton>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </Tarjeta>
      <DialogoCausa
        titulo={`Rechazar ${rechazando?.razonSocial ?? ""}`}
        etiqueta="Causa del rechazo (se envía a la empresa)"
        abierto={!!rechazando}
        alCerrar={() => setRechazando(null)}
        alConfirmar={async (causa) => {
          await api.patch(`/empresas/${rechazando!.id}/estado`, { estado: "RECHAZADA", causa });
          recargar();
        }}
      />
    </>
  );
}
