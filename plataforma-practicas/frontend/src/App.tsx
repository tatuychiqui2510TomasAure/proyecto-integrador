import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./componentes/Layout";
import { Convenios } from "./paginas/coordinador/Convenios";
import { Empresas } from "./paginas/coordinador/Empresas";
import { PanelIndicadores } from "./paginas/coordinador/Indicadores";
import { Postulaciones } from "./paginas/coordinador/Postulaciones";
import { Usuarios } from "./paginas/coordinador/Usuarios";
import { MiEmpresa } from "./paginas/empresa/MiEmpresa";
import { MiPerfil, MisPostulaciones, OfertasEstudiante } from "./paginas/estudiante/Estudiante";
import { Ofertas } from "./paginas/Ofertas";
import { INICIO_POR_ROL, Ingresar, Recuperar, RegistroEmpresa, Restablecer, VerificarPazYSalvo } from "./paginas/Publicas";
import { ProveedorSesion, useSesion } from "./sesion";
import type { Rol } from "./tipos";

/** Protege las rutas por rol en el cliente; el backend aplica el mismo control (RBAC). */
function SoloRol({ rol, children }: { rol: Rol; children: ReactNode }) {
  const { usuario, cargando } = useSesion();
  if (cargando) return <p className="p-8 text-center text-sm text-slate-500">Cargando…</p>;
  if (!usuario) return <Navigate to="/ingresar" replace />;
  if (usuario.rol !== rol) return <Navigate to={INICIO_POR_ROL[usuario.rol]} replace />;
  return <>{children}</>;
}

function Inicio() {
  const { usuario, cargando } = useSesion();
  if (cargando) return null;
  return <Navigate to={usuario ? INICIO_POR_ROL[usuario.rol] : "/ingresar"} replace />;
}

export default function App() {
  return (
    <ProveedorSesion>
      <BrowserRouter>
        <Routes>
          <Route path="/ingresar" element={<Ingresar />} />
          <Route path="/recuperar" element={<Recuperar />} />
          <Route path="/restablecer" element={<Restablecer />} />
          <Route path="/registro-empresa" element={<RegistroEmpresa />} />
          <Route path="/verificar/:codigo" element={<VerificarPazYSalvo />} />

          <Route path="/coordinacion" element={<SoloRol rol="COORDINADOR"><Layout /></SoloRol>}>
            <Route path="postulaciones" element={<Postulaciones />} />
            <Route path="empresas" element={<Empresas />} />
            <Route path="convenios" element={<Convenios />} />
            <Route path="ofertas" element={<Ofertas />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="indicadores" element={<PanelIndicadores />} />
          </Route>

          <Route path="/estudiante" element={<SoloRol rol="ESTUDIANTE"><Layout /></SoloRol>}>
            <Route path="ofertas" element={<OfertasEstudiante />} />
            <Route path="postulaciones" element={<MisPostulaciones />} />
            <Route path="perfil" element={<MiPerfil />} />
          </Route>

          <Route path="/empresa" element={<SoloRol rol="EMPRESA"><Layout /></SoloRol>}>
            <Route path="ofertas" element={<Ofertas />} />
            <Route path="postulantes" element={<Postulaciones />} />
            <Route path="datos" element={<MiEmpresa />} />
          </Route>

          <Route path="*" element={<Inicio />} />
        </Routes>
      </BrowserRouter>
    </ProveedorSesion>
  );
}
