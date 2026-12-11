// Páginas sin sesión: ingreso (HU-01), recuperación (HU-02) y registro de empresa (HU-05).
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Aviso, Boton, Campo, Entrada, mensajeError, Selector } from "../componentes/ui";
import { useSesion } from "../sesion";
import type { Rol } from "../tipos";

export const INICIO_POR_ROL: Record<Rol, string> = {
  COORDINADOR: "/coordinacion/postulaciones",
  ESTUDIANTE: "/estudiante/ofertas",
  EMPRESA: "/empresa/ofertas",
};

function Marco({ titulo, children, ancho = "max-w-md" }: { titulo: string; children: ReactNode; ancho?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-marca-800 to-marca-600 p-4">
      <div className={`w-full ${ancho} rounded-xl bg-white p-8 shadow-xl`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-marca-600">Universidad de Pamplona</p>
        <h1 className="mb-6 mt-1 text-xl font-semibold text-slate-900">{titulo}</h1>
        {children}
      </div>
    </div>
  );
}

export function Ingresar() {
  const { iniciar, avisoExpirada } = useSesion();
  const navegar = useNavigate();
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError("");
    try {
      const u = await iniciar(correo, contrasena);
      navegar(INICIO_POR_ROL[u.rol]);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Marco titulo="Plataforma de Prácticas Profesionales">
      <form onSubmit={enviar} className="space-y-4">
        {avisoExpirada && <Aviso tipo="info">Su sesión se cerró por inactividad. Ingrese de nuevo.</Aviso>}
        <Campo etiqueta="Correo">
          <Entrada type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </Campo>
        <Campo etiqueta="Contraseña">
          <Entrada type="password" autoComplete="current-password" required value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
        </Campo>
        <Aviso>{error}</Aviso>
        <Boton type="submit" className="w-full" disabled={enviando}>
          {enviando ? "Ingresando…" : "Ingresar"}
        </Boton>
      </form>
      <div className="mt-6 flex justify-between text-sm">
        <Link to="/recuperar" className="text-marca-600 hover:underline">
          ¿Olvidó su contraseña?
        </Link>
        <Link to="/registro-empresa" className="text-marca-600 hover:underline">
          Registrar empresa
        </Link>
      </div>
    </Marco>
  );
}

export function Recuperar() {
  const [correo, setCorreo] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  return (
    <Marco titulo="Recuperar contraseña">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            setMensaje((await api.post<{ mensaje: string }>("/auth/recuperar", { correo })).mensaje);
          } catch (err) {
            setError(mensajeError(err));
          }
        }}
      >
        <p className="text-sm text-slate-600">Le enviaremos un enlace para crear una nueva contraseña. El enlace vence en 1 hora.</p>
        <Campo etiqueta="Correo registrado">
          <Entrada type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </Campo>
        <Aviso tipo="exito">{mensaje}</Aviso>
        <Aviso>{error}</Aviso>
        <Boton type="submit" className="w-full">
          Enviar enlace
        </Boton>
      </form>
      <Link to="/ingresar" className="mt-6 block text-sm text-marca-600 hover:underline">
        Volver al ingreso
      </Link>
    </Marco>
  );
}

export function Restablecer() {
  const [params] = useSearchParams();
  const [contrasena, setContrasena] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  return (
    <Marco titulo="Crear nueva contraseña">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          if (contrasena !== confirmacion) return setError("Las contraseñas no coinciden");
          try {
            setMensaje((await api.post<{ mensaje: string }>("/auth/restablecer", { token: params.get("token"), contrasena })).mensaje);
          } catch (err) {
            setError(mensajeError(err));
          }
        }}
      >
        <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 8 caracteres, con al menos una letra y un número.">
          <Entrada type="password" autoComplete="new-password" required value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
        </Campo>
        <Campo etiqueta="Confirmar contraseña">
          <Entrada type="password" autoComplete="new-password" required value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
        </Campo>
        <Aviso tipo="exito">{mensaje}</Aviso>
        <Aviso>{error}</Aviso>
        {!mensaje && (
          <Boton type="submit" className="w-full">
            Guardar contraseña
          </Boton>
        )}
      </form>
      <Link to="/ingresar" className="mt-6 block text-sm text-marca-600 hover:underline">
        Ir al ingreso
      </Link>
    </Marco>
  );
}

const vacio = {
  nit: "",
  razonSocial: "",
  sector: "PRIVADO",
  direccion: "",
  telefono: "",
  nombre: "",
  correo: "",
  cargo: "",
  contrasena: "",
};

export function RegistroEmpresa() {
  const [f, setF] = useState(vacio);
  const [acepta, setAcepta] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");
  const cambio = (k: keyof typeof vacio) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  if (listo) {
    return (
      <Marco titulo="Solicitud enviada">
        <Aviso tipo="exito">{listo}</Aviso>
        <Link to="/ingresar" className="mt-6 block text-sm text-marca-600 hover:underline">
          Ir al ingreso
        </Link>
      </Marco>
    );
  }

  return (
    <Marco titulo="Solicitud de registro de empresa" ancho="max-w-2xl">
      <form
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            const r = await api.post<{ mensaje: string }>("/empresas", {
              empresa: { nit: f.nit, razonSocial: f.razonSocial, sector: f.sector, direccion: f.direccion, telefono: f.telefono },
              representante: { nombre: f.nombre, correo: f.correo, cargo: f.cargo, contrasena: f.contrasena },
              aceptaPolitica: acepta,
            });
            setListo(r.mensaje);
          } catch (err) {
            setError(mensajeError(err));
          }
        }}
      >
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-slate-900">Datos de la empresa</legend>
          <Campo etiqueta="NIT" ayuda="Ej. 900123456-7">
            <Entrada required value={f.nit} onChange={cambio("nit")} />
          </Campo>
          <Campo etiqueta="Razón social">
            <Entrada required value={f.razonSocial} onChange={cambio("razonSocial")} />
          </Campo>
          <Campo etiqueta="Sector">
            <Selector value={f.sector} onChange={cambio("sector")}>
              <option value="PRIVADO">Privado</option>
              <option value="PUBLICO">Público</option>
              <option value="ONG">ONG</option>
              <option value="OTRO">Otro</option>
            </Selector>
          </Campo>
          <Campo etiqueta="Teléfono">
            <Entrada required value={f.telefono} onChange={cambio("telefono")} />
          </Campo>
          <div className="sm:col-span-2">
            <Campo etiqueta="Dirección">
              <Entrada required value={f.direccion} onChange={cambio("direccion")} />
            </Campo>
          </div>
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold text-slate-900">Representante (será el usuario de la empresa)</legend>
          <Campo etiqueta="Nombre completo">
            <Entrada required value={f.nombre} onChange={cambio("nombre")} />
          </Campo>
          <Campo etiqueta="Cargo">
            <Entrada required value={f.cargo} onChange={cambio("cargo")} />
          </Campo>
          <Campo etiqueta="Correo">
            <Entrada type="email" required value={f.correo} onChange={cambio("correo")} />
          </Campo>
          <Campo etiqueta="Contraseña" ayuda="Mínimo 8 caracteres, con letras y números.">
            <Entrada type="password" autoComplete="new-password" required value={f.contrasena} onChange={cambio("contrasena")} />
          </Campo>
        </fieldset>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
          <span>Autorizo el tratamiento de mis datos personales conforme a la Ley 1581 de 2012 y la política de la Universidad de Pamplona.</span>
        </label>
        <Aviso>{error}</Aviso>
        <div className="flex items-center justify-between">
          <Link to="/ingresar" className="text-sm text-marca-600 hover:underline">
            Volver
          </Link>
          <Boton type="submit" disabled={!acepta}>
            Enviar solicitud
          </Boton>
        </div>
      </form>
    </Marco>
  );
}

/** HU-16 / RF-21: verificación pública del paz y salvo con el código impreso en el PDF. */
export function VerificarPazYSalvo() {
  const { codigo = "" } = useParams();
  const [datos, setDatos] = useState<{ estudiante: string; programa: string; empresa: string; expedido: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api
      .get<{ estudiante: string; programa: string; empresa: string; expedido: string }>(`/paz-y-salvo/verificar/${encodeURIComponent(codigo)}`)
      .then(setDatos)
      .catch(() => setError("No existe un paz y salvo con ese código. Revise que lo haya copiado completo."));
  }, [codigo]);
  return (
    <Marco titulo="Verificación de paz y salvo">
      {!datos && !error && <p className="text-sm text-slate-500">Verificando…</p>}
      <Aviso>{error}</Aviso>
      {datos && (
        <div className="space-y-4">
          <Aviso tipo="exito">Documento auténtico, expedido por la Coordinación de Prácticas Profesionales.</Aviso>
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <dt className="text-slate-500">Estudiante</dt>
            <dd className="col-span-2 font-medium">{datos.estudiante}</dd>
            <dt className="text-slate-500">Programa</dt>
            <dd className="col-span-2">{datos.programa}</dd>
            <dt className="text-slate-500">Empresa</dt>
            <dd className="col-span-2">{datos.empresa}</dd>
            <dt className="text-slate-500">Expedido</dt>
            <dd className="col-span-2">{new Date(datos.expedido).toLocaleDateString("es-CO", { dateStyle: "long" })}</dd>
          </dl>
          <p className="break-all text-xs text-slate-400">Código: {codigo}</p>
        </div>
      )}
    </Marco>
  );
}