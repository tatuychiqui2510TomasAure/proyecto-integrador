// Datos de la empresa, estado de su registro (HU-05) y sus convenios (HU-07).
import { api } from "../../api";
import { Aviso, Insignia, Tarjeta, Titulo, useDatos } from "../../componentes/ui";
import { useSesion } from "../../sesion";
import type { Convenio, Empresa } from "../../tipos";
import { TablaConvenios } from "../coordinador/Convenios";

export function MiEmpresa() {
  const { usuario } = useSesion();
  const empresa = useDatos(() => api.get<Empresa>(`/empresas/${usuario!.empresa!.id}`));
  const convenios = useDatos(() => api.get<Convenio[]>("/convenios"));
  const e = empresa.datos;

  return (
    <>
      <Titulo>Mi empresa</Titulo>
      <Aviso>{empresa.error || convenios.error}</Aviso>
      {e && (
        <div className="space-y-6">
          <Tarjeta
            titulo={e.razonSocial}
            acciones={<Insignia color={e.estado === "APROBADA" ? "verde" : e.estado === "PENDIENTE" ? "ambar" : "rojo"}>{e.estado.toLowerCase()}</Insignia>}
          >
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">NIT</dt>
                <dd>{e.nit}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Sector</dt>
                <dd>{e.sector.toLowerCase()}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Dirección</dt>
                <dd>{e.direccion}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Teléfono</dt>
                <dd>{e.telefono}</dd>
              </div>
            </dl>
            {e.estado === "PENDIENTE" && <p className="mt-4 text-sm text-amber-800">Coordinación está revisando su solicitud. Le avisaremos por correo.</p>}
            {e.causaRechazo && <p className="mt-4 text-sm text-red-700">Causa del rechazo: {e.causaRechazo}</p>}
          </Tarjeta>
          <Tarjeta titulo="Convenios con la universidad">
            {convenios.datos && <TablaConvenios convenios={convenios.datos} />}
            <p className="mt-3 text-xs text-slate-500">Para publicar ofertas se necesita un convenio vigente. La renovación la gestiona coordinación.</p>
          </Tarjeta>
        </div>
      )}
    </>
  );
}
