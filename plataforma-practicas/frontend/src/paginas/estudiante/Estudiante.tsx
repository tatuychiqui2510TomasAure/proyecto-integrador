// Panel del estudiante: perfil (HU-04), ofertas (HU-09), postulación (HU-10) y seguimiento.
import { useState } from "react";
import { Link } from "react-router-dom";
import { abrirPdf, api, consulta } from "../../api";
import { DocumentosPractica } from "../../componentes/Documentos";
import { SeccionEvaluacion } from "../../componentes/Evaluacion";
import { AccionesPostulacion, BarraEstados, Historial } from "../../componentes/Postulacion";
import { Aviso, Boton, Campo, Entrada, Insignia, InsigniaEstado, Modal, mensajeError, Selector, SelectorArchivo, Tarjeta, Titulo, useDatos, Vacio } from "../../componentes/ui";
import { useSesion } from "../../sesion";
import { fecha, fechaHora, type Oferta, type Postulacion, type Programa } from "../../tipos";
import { TarjetaOferta } from "../Ofertas";

interface Perfil {
  usuarioId: number;
  codigo: string;
  semestre: number | null;
  creditos: number;
  promedio: string;
  telefono: string | null;
  tieneHojaVida: boolean;
  perfilCompleto: boolean;
  programa: Programa;
  usuario: { nombre: string; correo: string };
}

export function MiPerfil() {
  const { recargar: recargarSesion } = useSesion();
  const { datos: p, recargar, error } = useDatos(() => api.get<Perfil>("/estudiantes/yo"));
  const [mensaje, setMensaje] = useState("");
  const [fallo, setFallo] = useState("");

  const guardar = async (accion: () => Promise<unknown>, ok: string) => {
    setMensaje("");
    setFallo("");
    try {
      await accion();
      setMensaje(ok);
      recargar();
      recargarSesion();
    } catch (e) {
      setFallo(mensajeError(e));
    }
  };

  if (!p) return <Aviso>{error}</Aviso>;
  const cumpleCreditos = p.creditos >= p.programa.creditosMinimos;
  const cumplePromedio = Number(p.promedio) >= Number(p.programa.promedioMinimo);

  return (
    <>
      <Titulo sub="Con el perfil completo (semestre, teléfono y hoja de vida en PDF) puede postularse a las ofertas.">Mi perfil</Titulo>
      <div className="grid gap-6 md:grid-cols-2">
        <Tarjeta titulo="Datos académicos" acciones={p.perfilCompleto ? <Insignia color="verde">Perfil completo</Insignia> : <Insignia color="ambar">Perfil incompleto</Insignia>}>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <dt className="text-slate-500">Nombre</dt>
            <dd>{p.usuario.nombre}</dd>
            <dt className="text-slate-500">Código</dt>
            <dd>{p.codigo}</dd>
            <dt className="text-slate-500">Programa</dt>
            <dd>{p.programa.nombre}</dd>
            <dt className="text-slate-500">Créditos aprobados</dt>
            <dd className={cumpleCreditos ? "" : "text-red-700"}>
              {p.creditos} (mínimo {p.programa.creditosMinimos})
            </dd>
            <dt className="text-slate-500">Promedio</dt>
            <dd className={cumplePromedio ? "" : "text-red-700"}>
              {Number(p.promedio).toFixed(2)} (mínimo {Number(p.programa.promedioMinimo).toFixed(2)})
            </dd>
          </dl>
          <p className="mt-4 text-xs text-slate-500">Los créditos y el promedio los registra coordinación. Si no coinciden con su historia académica, comuníquese con ella.</p>
        </Tarjeta>
        <Tarjeta titulo="Contacto y hoja de vida">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              guardar(() => api.patch("/estudiantes/yo", { semestre: Number(f.get("semestre")), telefono: f.get("telefono") }), "Datos guardados.");
            }}
          >
            <div className="grid grid-cols-2 gap-4">
              <Campo etiqueta="Semestre">
                <Entrada type="number" name="semestre" min={1} max={12} required defaultValue={p.semestre ?? ""} />
              </Campo>
              <Campo etiqueta="Teléfono">
                <Entrada name="telefono" required defaultValue={p.telefono ?? ""} />
              </Campo>
            </div>
            <Boton type="submit" variante="secundario">
              Guardar datos
            </Boton>
          </form>
          <form
            className="mt-6 space-y-3 border-t pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              guardar(() => api.put("/estudiantes/yo/hoja-vida", f), "Hoja de vida actualizada.");
              e.currentTarget.reset();
            }}
          >
            <Campo etiqueta="Hoja de vida" ayuda="Solo PDF de hasta 5 MB.">
              <SelectorArchivo name="archivo" accept="application/pdf" required />
            </Campo>
            <div className="flex items-center gap-3">
              <Boton type="submit" variante="secundario">
                Subir hoja de vida
              </Boton>
              {p.tieneHojaVida && (
                <button type="button" className="text-sm text-marca-600 underline" onClick={() => abrirPdf(`/estudiantes/${p.usuarioId}/hoja-vida`)}>
                  Ver la actual
                </button>
              )}
            </div>
          </form>
          <div className="mt-4 space-y-2">
            <Aviso tipo="exito">{mensaje}</Aviso>
            <Aviso>{fallo}</Aviso>
          </div>
        </Tarjeta>
      </div>
    </>
  );
}

export function OfertasEstudiante() {
  const { usuario } = useSesion();
  const [filtros, setFiltros] = useState({ programaId: "", modalidad: "", q: "" });
  const programas = useDatos(() => api.get<Programa[]>("/programas"));
  const { datos, recargar, error } = useDatos(() => api.get<Oferta[]>(`/ofertas${consulta(filtros)}`), [filtros.programaId, filtros.modalidad, filtros.q]);
  const [postulando, setPostulando] = useState<Oferta | null>(null);

  return (
    <>
      <Titulo sub="Solo se muestran las ofertas abiertas. Puede filtrar por programa y modalidad.">Ofertas de práctica</Titulo>
      {usuario?.estudiante && !usuario.estudiante.perfilCompleto && (
        <div className="mb-4">
          <Aviso tipo="info">
            Para postularse debe completar su perfil. <Link to="/estudiante/perfil" className="underline">Ir a mi perfil</Link>
          </Aviso>
        </div>
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Selector value={filtros.programaId} onChange={(e) => setFiltros({ ...filtros, programaId: e.target.value })}>
          <option value="">Todos los programas</option>
          {programas.datos?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Selector>
        <Selector value={filtros.modalidad} onChange={(e) => setFiltros({ ...filtros, modalidad: e.target.value })}>
          <option value="">Cualquier modalidad</option>
          <option value="PRESENCIAL">Presencial</option>
          <option value="REMOTA">Remota</option>
          <option value="HIBRIDA">Híbrida</option>
        </Selector>
        <Entrada placeholder="Buscar por cargo o empresa" value={filtros.q} onChange={(e) => setFiltros({ ...filtros, q: e.target.value })} />
      </div>
      <Aviso>{error}</Aviso>
      {datos?.length === 0 && <Vacio>No hay ofertas abiertas con esos filtros.</Vacio>}
      <div className="grid gap-4 md:grid-cols-2">
        {datos?.map((o) => (
          <TarjetaOferta key={o.id} o={o}>
            {o.yaPostulado ? (
              <Insignia color="azul">Ya se postuló</Insignia>
            ) : (
              <Boton onClick={() => setPostulando(o)} disabled={o.cuposDisponibles === 0}>
                Postularme
              </Boton>
            )}
          </TarjetaOferta>
        ))}
      </div>
      {postulando && <Postularse oferta={postulando} alCerrar={() => setPostulando(null)} alPostular={recargar} />}
    </>
  );
}

function Postularse({ oferta, alCerrar, alPostular }: { oferta: Oferta; alCerrar: () => void; alPostular: () => void }) {
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  return (
    <Modal titulo={`Postularme a: ${oferta.titulo}`} abierto alCerrar={alCerrar}>
      {listo ? (
        <div className="space-y-4">
          <Aviso tipo="exito">Postulación enviada. Coordinación verificará sus requisitos y le avisaremos por correo cada cambio de estado.</Aviso>
          <Link to="/estudiante/postulaciones" className="text-sm text-marca-600 underline">
            Ver mis postulaciones
          </Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setEnviando(true);
            const f = new FormData(e.currentTarget);
            for (const k of ["hojaVida", "soporte"]) if (!(f.get(k) as File)?.size) f.delete(k);
            try {
              await api.post(`/ofertas/${oferta.id}/postulaciones`, f);
              setListo(true);
              alPostular();
            } catch (err) {
              setError(mensajeError(err));
            } finally {
              setEnviando(false);
            }
          }}
        >
          <p className="text-sm text-slate-700">{oferta.perfil}</p>
          <Campo etiqueta="Hoja de vida (opcional)" ayuda="Si no adjunta una, se usa la de su perfil. Solo PDF de hasta 5 MB.">
            <SelectorArchivo name="hojaVida" accept="application/pdf" />
          </Campo>
          <Campo etiqueta="Soporte de prerrequisitos (opcional)" ayuda="Por ejemplo, certificado de notas en PDF.">
            <SelectorArchivo name="soporte" accept="application/pdf" />
          </Campo>
          <Aviso>{error}</Aviso>
          <div className="flex justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton type="submit" disabled={enviando}>
              Confirmar postulación
            </Boton>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function MisPostulaciones() {
  const { datos, recargar, error } = useDatos(() => api.get<Postulacion[]>("/postulaciones"));
  return (
    <>
      <Titulo sub="Estado de cada postulación y, si fue aceptado, el seguimiento de su práctica. Cada cambio le llega por correo y en la campana de avisos.">Mis postulaciones</Titulo>
      <Aviso>{error}</Aviso>
      {datos?.length === 0 && <Vacio>Aún no se ha postulado a ninguna oferta.</Vacio>}
      <div className="space-y-4">
        {datos?.map((p) => (
          <TarjetaPostulacion key={p.id} p={p} alCambiar={recargar} />
        ))}
      </div>
    </>
  );
}

function TarjetaPostulacion({ p, alCambiar }: { p: Postulacion; alCambiar: () => void }) {
  const [verHistorial, setVerHistorial] = useState(false);
  const detalle = useDatos(() => (verHistorial ? api.get<Postulacion>(`/postulaciones/${p.id}`) : Promise.resolve(null)), [verHistorial, p.estado]);

  return (
    <Tarjeta
      titulo={
        <span>
          {p.oferta.titulo} <span className="font-normal text-slate-500">· {p.oferta.empresa.razonSocial}</span>
        </span>
      }
      acciones={<InsigniaEstado estado={p.estado} />}
    >
      <div className="space-y-4">
        <BarraEstados estado={p.estado} historial={p.historial} />
        <p className="text-xs text-slate-500">Postulado el {fecha(p.fecha)}</p>
        {p.fechaEntrevista && <Aviso tipo="info">Entrevista programada: {fechaHora(p.fechaEntrevista)}</Aviso>}
        {p.estado === "CERRADA" && p.causaCierre && <Aviso>Causa: {p.causaCierre}</Aviso>}

        {p.practica && p.estado !== "CERRADA" && <DocumentosPractica p={p} rol="ESTUDIANTE" alCambiar={alCambiar} />}
        <SeccionEvaluacion p={p} rol="ESTUDIANTE" alCambiar={alCambiar} />

        <div className="flex flex-wrap items-center gap-3">
          <AccionesPostulacion p={p} alCambiar={alCambiar} textoCerrar="Retirar postulación" />
          <button className="text-sm text-marca-600 underline" onClick={() => setVerHistorial(!verHistorial)}>
            {verHistorial ? "Ocultar historial" : "Ver historial"}
          </button>
        </div>
        {verHistorial && detalle.datos?.historial && <Historial p={detalle.datos} />}
      </div>
    </Tarjeta>
  );
}
