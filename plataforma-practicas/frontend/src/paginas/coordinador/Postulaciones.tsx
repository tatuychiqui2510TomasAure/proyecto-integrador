// HU-11 y HU-13: coordinación verifica requisitos, revisa el plan de trabajo y autoriza el inicio.
// La empresa usa la misma vista (HU-12) filtrada a sus ofertas.
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, consulta } from "../../api";
import { DocumentosPractica } from "../../componentes/Documentos";
import { SeccionEvaluacion } from "../../componentes/Evaluacion";
import { AccionesPostulacion, BarraEstados, EnlacesArchivos, Historial } from "../../componentes/Postulacion";
import { Aviso, Boton, InsigniaEstado, Modal, Selector, Tarjeta, Titulo, useDatos, Vacio } from "../../componentes/ui";
import { useSesion } from "../../sesion";
import { fecha, fechaHora, NOMBRE_ESTADO, type EstadoPostulacion, type Postulacion } from "../../tipos";

const ESTADOS = Object.keys(NOMBRE_ESTADO) as EstadoPostulacion[];

function Requisitos({ e }: { e: Postulacion["estudiante"] }) {
  const okCreditos = e.creditos >= e.programa.creditosMinimos;
  const okPromedio = Number(e.promedio) >= Number(e.programa.promedioMinimo);
  const marca = (ok: boolean) => <span className={ok ? "text-emerald-700" : "text-red-700"}>{ok ? "✔" : "✖"}</span>;
  return (
    <p className="text-xs text-slate-600">
      {marca(okCreditos)} {e.creditos}/{e.programa.creditosMinimos} créditos · {marca(okPromedio)} promedio {Number(e.promedio).toFixed(2)} (mín.{" "}
      {Number(e.programa.promedioMinimo).toFixed(2)})
    </p>
  );
}

export function Postulaciones() {
  const { usuario } = useSesion();
  const esCoordinador = usuario?.rol === "COORDINADOR";
  const [estado, setEstado] = useState<string>(esCoordinador ? "POSTULADO" : "");
  // Los avisos (HU-15) enlazan con ?ver=<id> para abrir directamente el detalle.
  const [busqueda, setBusqueda] = useSearchParams();
  const ver = Number(busqueda.get("ver")) || null;
  const [elegida, setDetalle] = useState<number | null>(null);
  const detalle = ver ?? elegida;
  const cerrarDetalle = () => {
    setDetalle(null);
    if (ver) setBusqueda({}, { replace: true });
  };
  const { datos, recargar, error } = useDatos(() => api.get<Postulacion[]>(`/postulaciones${consulta({ estado })}`), [estado]);

  return (
    <>
      <Titulo
        sub={
          esCoordinador
            ? "Verifique requisitos, autorice el inicio de las prácticas y revise el plan de trabajo y los informes de cada estudiante."
            : "Postulantes a sus ofertas. Preseleccione, registre la entrevista y acepte o rechace."
        }
      >
        {esCoordinador ? "Postulaciones" : "Postulantes"}
      </Titulo>
      <Tarjeta
        titulo={
          <Selector value={estado} onChange={(e) => setEstado(e.target.value)} className="w-56">
            <option value="">Todos los estados</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {NOMBRE_ESTADO[e]}
              </option>
            ))}
          </Selector>
        }
      >
        <Aviso>{error}</Aviso>
        {datos?.length === 0 && <Vacio>No hay postulaciones en este estado.</Vacio>}
        <ul className="divide-y">
          {datos?.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 py-4 md:flex-row md:items-center">
              <div className="flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{p.estudiante.usuario.nombre}</p>
                  <InsigniaEstado estado={p.estado} />
                </div>
                <p className="text-sm text-slate-600">
                  {p.oferta.titulo} · {p.oferta.empresa.razonSocial} · {p.estudiante.programa.nombre}
                </p>
                <Requisitos e={p.estudiante} />
                {p.fechaEntrevista && <p className="text-xs text-marca-700">Entrevista: {fechaHora(p.fechaEntrevista)}</p>}
                <EnlacesArchivos p={p} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <AccionesPostulacion p={p} alCambiar={recargar} />
                <Boton variante="secundario" onClick={() => setDetalle(p.id)}>
                  Detalle
                </Boton>
              </div>
            </li>
          ))}
        </ul>
      </Tarjeta>
      {detalle && <DetallePostulacion id={detalle} alCerrar={cerrarDetalle} alCambiar={recargar} />}
    </>
  );
}

/** Detalle con historial; coordinación aprueba o devuelve el plan de trabajo desde aquí. */
export function DetallePostulacion({ id, alCerrar, alCambiar }: { id: number; alCerrar: () => void; alCambiar: () => void }) {
  const { usuario } = useSesion();
  const { datos: p, recargar, error } = useDatos(() => api.get<Postulacion>(`/postulaciones/${id}`), [id]);
  const actualizar = () => {
    recargar();
    alCambiar();
  };

  return (
    <Modal titulo="Detalle de la postulación" abierto alCerrar={alCerrar}>
      <Aviso>{error}</Aviso>
      {p && (
        <div className="space-y-5">
          <div>
            <p className="font-medium">{p.estudiante.usuario.nombre} · {p.estudiante.codigo}</p>
            <p className="text-sm text-slate-600">
              {p.oferta.titulo} — {p.oferta.empresa.razonSocial}
            </p>
            <p className="text-xs text-slate-500">Postulado el {fecha(p.fecha)} · {p.estudiante.usuario.correo}</p>
          </div>
          <BarraEstados estado={p.estado} historial={p.historial} />
          <EnlacesArchivos p={p} />
          {p.practica && usuario && <DocumentosPractica p={p} rol={usuario.rol} alCambiar={actualizar} />}
          {usuario && <SeccionEvaluacion p={p} rol={usuario.rol} alCambiar={actualizar} />}
          <AccionesPostulacion p={p} alCambiar={actualizar} />
          {p.historial && (
            <div>
              <p className="mb-2 text-sm font-medium">Historial</p>
              <Historial p={p} />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
