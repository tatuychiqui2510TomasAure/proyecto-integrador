// HU-03: coordinación crea, edita y desactiva cuentas.
import { useState } from "react";
import { api, consulta } from "../../api";
import { Aviso, Boton, Campo, Entrada, Insignia, Modal, mensajeError, Selector, Tarjeta, Titulo, useDatos, Vacio } from "../../componentes/ui";
import { useSesion } from "../../sesion";
import type { Empresa, Programa, Rol, Usuario } from "../../tipos";

const NOMBRE_ROL: Record<Rol, string> = { ESTUDIANTE: "Estudiante", EMPRESA: "Empresa", COORDINADOR: "Coordinador" };

export function Usuarios() {
  const { usuario: yo } = useSesion();
  const [rol, setRol] = useState("");
  const [q, setQ] = useState("");
  const [creando, setCreando] = useState(false);
  const [editando, setEditando] = useState<Usuario | null>(null);
  const [error, setError] = useState("");
  const { datos, recargar, error: errorCarga } = useDatos(() => api.get<Usuario[]>(`/usuarios${consulta({ rol, q })}`), [rol, q]);

  const cambiarActivo = async (u: Usuario) => {
    try {
      await api.patch(`/usuarios/${u.id}/estado`, { activo: !u.activo });
      recargar();
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  return (
    <>
      <Titulo sub="Las cuentas nuevas reciben por correo un enlace para definir su contraseña.">Usuarios</Titulo>
      <Tarjeta
        acciones={<Boton onClick={() => setCreando(true)}>Nuevo usuario</Boton>}
        titulo={
          <div className="flex flex-wrap gap-2">
            <Selector value={rol} onChange={(e) => setRol(e.target.value)} className="w-40">
              <option value="">Todos los roles</option>
              <option value="ESTUDIANTE">Estudiantes</option>
              <option value="EMPRESA">Empresas</option>
              <option value="COORDINADOR">Coordinadores</option>
            </Selector>
            <Entrada placeholder="Buscar por nombre, correo o código" value={q} onChange={(e) => setQ(e.target.value)} className="w-72" />
          </div>
        }
      >
        <Aviso>{error || errorCarga}</Aviso>
        {datos?.length === 0 && <Vacio>No hay usuarios con esos filtros.</Vacio>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Nombre</th>
                <th>Rol</th>
                <th>Detalle</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {datos?.map((u) => (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="py-2">
                    <p className="font-medium">{u.nombre}</p>
                    <p className="text-xs text-slate-500">{u.correo}</p>
                  </td>
                  <td>{NOMBRE_ROL[u.rol]}</td>
                  <td className="text-xs text-slate-600">
                    {u.estudiante && `${u.estudiante.codigo} · ${u.estudiante.programa.nombre} · ${u.estudiante.creditos} créditos · prom. ${Number(u.estudiante.promedio).toFixed(2)}`}
                    {u.usuarioEmpresa && `${u.usuarioEmpresa.empresa.razonSocial} · ${u.usuarioEmpresa.cargo}`}
                  </td>
                  <td>{u.activo ? <Insignia color="verde">Activo</Insignia> : <Insignia color="rojo">Inactivo</Insignia>}</td>
                  <td className="space-x-2 whitespace-nowrap text-right">
                    <Boton variante="secundario" onClick={() => setEditando(u)}>
                      Editar
                    </Boton>
                    {u.id !== yo?.id && (
                      <Boton variante={u.activo ? "peligro" : "secundario"} onClick={() => cambiarActivo(u)}>
                        {u.activo ? "Desactivar" : "Activar"}
                      </Boton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>
      <NuevoUsuario abierto={creando} alCerrar={() => setCreando(false)} alCrear={recargar} />
      {editando && <EditarUsuario u={editando} alCerrar={() => setEditando(null)} alGuardar={recargar} />}
    </>
  );
}

function NuevoUsuario({ abierto, alCerrar, alCrear }: { abierto: boolean; alCerrar: () => void; alCrear: () => void }) {
  const inicial = { rol: "ESTUDIANTE", nombre: "", correo: "", codigo: "", programaId: "", creditos: "", promedio: "", empresaId: "", cargo: "" };
  const [f, setF] = useState(inicial);
  const [error, setError] = useState("");
  const programas = useDatos(() => api.get<Programa[]>("/programas"));
  const empresas = useDatos(() => api.get<Empresa[]>("/empresas?estado=APROBADA"));
  const cambio = (k: keyof typeof inicial) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const enviar = async () => {
    setError("");
    const base = { rol: f.rol, nombre: f.nombre, correo: f.correo };
    const cuerpo =
      f.rol === "ESTUDIANTE"
        ? { ...base, codigo: f.codigo, programaId: Number(f.programaId), creditos: Number(f.creditos), promedio: Number(f.promedio) }
        : f.rol === "EMPRESA"
          ? { ...base, empresaId: Number(f.empresaId), cargo: f.cargo, esTutor: true }
          : base;
    try {
      await api.post("/usuarios", cuerpo);
      setF(inicial);
      alCrear();
      alCerrar();
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  return (
    <Modal titulo="Nuevo usuario" abierto={abierto} alCerrar={alCerrar}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
      >
        <Campo etiqueta="Rol">
          <Selector value={f.rol} onChange={cambio("rol")}>
            <option value="ESTUDIANTE">Estudiante</option>
            <option value="EMPRESA">Tutor de empresa</option>
            <option value="COORDINADOR">Coordinador</option>
          </Selector>
        </Campo>
        <Campo etiqueta="Nombre completo">
          <Entrada required value={f.nombre} onChange={cambio("nombre")} />
        </Campo>
        <div className="sm:col-span-2">
          <Campo etiqueta="Correo">
            <Entrada type="email" required value={f.correo} onChange={cambio("correo")} />
          </Campo>
        </div>
        {f.rol === "ESTUDIANTE" && (
          <>
            <Campo etiqueta="Código">
              <Entrada required value={f.codigo} onChange={cambio("codigo")} />
            </Campo>
            <Campo etiqueta="Programa">
              <Selector required value={f.programaId} onChange={cambio("programaId")}>
                <option value="">Seleccione…</option>
                {programas.datos?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="Créditos aprobados">
              <Entrada type="number" min={0} required value={f.creditos} onChange={cambio("creditos")} />
            </Campo>
            <Campo etiqueta="Promedio acumulado">
              <Entrada type="number" min={0} max={5} step="0.01" required value={f.promedio} onChange={cambio("promedio")} />
            </Campo>
          </>
        )}
        {f.rol === "EMPRESA" && (
          <>
            <Campo etiqueta="Empresa">
              <Selector required value={f.empresaId} onChange={cambio("empresaId")}>
                <option value="">Seleccione…</option>
                {empresas.datos?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.razonSocial}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="Cargo">
              <Entrada required value={f.cargo} onChange={cambio("cargo")} />
            </Campo>
          </>
        )}
        <div className="sm:col-span-2 space-y-3">
          <Aviso>{error}</Aviso>
          <div className="flex justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton type="submit">Crear y enviar enlace</Boton>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/** Corrige el nombre, los datos académicos de un estudiante o el cargo de un usuario de empresa. El rol y el correo no cambian. */
function EditarUsuario({ u, alCerrar, alGuardar }: { u: Usuario; alCerrar: () => void; alGuardar: () => void }) {
  const e = u.estudiante;
  const [f, setF] = useState({
    nombre: u.nombre,
    codigo: e?.codigo ?? "",
    programaId: e ? String(e.programa.id) : "",
    creditos: e ? String(e.creditos) : "",
    promedio: e ? String(Number(e.promedio)) : "",
    cargo: u.usuarioEmpresa?.cargo ?? "",
  });
  const [esTutor, setEsTutor] = useState(u.usuarioEmpresa?.esTutor ?? false);
  const [error, setError] = useState("");
  const programas = useDatos(() => api.get<Programa[]>("/programas"));
  const cambio = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });

  const guardar = async () => {
    setError("");
    const cuerpo =
      u.rol === "ESTUDIANTE"
        ? { nombre: f.nombre, codigo: f.codigo, programaId: Number(f.programaId), creditos: Number(f.creditos), promedio: Number(f.promedio) }
        : u.rol === "EMPRESA"
          ? { nombre: f.nombre, cargo: f.cargo, esTutor }
          : { nombre: f.nombre };
    try {
      await api.patch(`/usuarios/${u.id}`, cuerpo);
      alGuardar();
      alCerrar();
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  return (
    <Modal titulo={`Editar a ${u.nombre}`} abierto alCerrar={alCerrar}>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          guardar();
        }}
      >
        <div className="sm:col-span-2">
          <Campo etiqueta="Nombre completo">
            <Entrada required minLength={3} value={f.nombre} onChange={cambio("nombre")} />
          </Campo>
        </div>
        <p className="text-xs text-slate-500 sm:col-span-2">
          {NOMBRE_ROL[u.rol]} · {u.correo}. El rol y el correo no se cambian.
        </p>
        {u.rol === "ESTUDIANTE" && (
          <>
            <Campo etiqueta="Código">
              <Entrada required value={f.codigo} onChange={cambio("codigo")} />
            </Campo>
            <Campo etiqueta="Programa">
              <Selector required value={f.programaId} onChange={cambio("programaId")}>
                {programas.datos?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo etiqueta="Créditos aprobados">
              <Entrada type="number" min={0} max={250} required value={f.creditos} onChange={cambio("creditos")} />
            </Campo>
            <Campo etiqueta="Promedio acumulado">
              <Entrada type="number" min={0} max={5} step="0.01" required value={f.promedio} onChange={cambio("promedio")} />
            </Campo>
            <p className="text-xs text-slate-500 sm:col-span-2">Los créditos y el promedio se usan para verificar los requisitos de las próximas postulaciones.</p>
          </>
        )}
        {u.rol === "EMPRESA" && (
          <>
            <Campo etiqueta="Cargo">
              <Entrada required value={f.cargo} onChange={cambio("cargo")} />
            </Campo>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={esTutor} onChange={(ev) => setEsTutor(ev.target.checked)} />
              Es tutor de prácticas
            </label>
          </>
        )}
        <div className="space-y-3 sm:col-span-2">
          <Aviso>{error}</Aviso>
          <div className="flex justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton type="submit">Guardar cambios</Boton>
          </div>
        </div>
      </form>
    </Modal>
  );
}
