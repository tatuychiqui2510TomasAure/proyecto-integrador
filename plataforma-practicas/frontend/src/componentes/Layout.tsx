import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useSesion } from "../sesion";
import type { Rol } from "../tipos";
import { Campana } from "./Campana";

// Cada rol ve solo las secciones que le corresponden (el backend vuelve a validarlo).
const MENU: Record<Rol, { a: string; texto: string }[]> = {
  COORDINADOR: [
    { a: "/coordinacion/indicadores", texto: "Indicadores" },
    { a: "/coordinacion/postulaciones", texto: "Postulaciones" },
    { a: "/coordinacion/empresas", texto: "Empresas" },
    { a: "/coordinacion/convenios", texto: "Convenios" },
    { a: "/coordinacion/ofertas", texto: "Ofertas" },
    { a: "/coordinacion/usuarios", texto: "Usuarios" },
  ],
  ESTUDIANTE: [
    { a: "/estudiante/ofertas", texto: "Ofertas" },
    { a: "/estudiante/postulaciones", texto: "Mis postulaciones" },
    { a: "/estudiante/perfil", texto: "Mi perfil" },
  ],
  EMPRESA: [
    { a: "/empresa/ofertas", texto: "Mis ofertas" },
    { a: "/empresa/postulantes", texto: "Postulantes" },
    { a: "/empresa/datos", texto: "Mi empresa" },
  ],
};

const NOMBRE_ROL: Record<Rol, string> = { COORDINADOR: "Coordinación", ESTUDIANTE: "Estudiante", EMPRESA: "Empresa" };

export function Layout() {
  const { usuario, cerrar } = useSesion();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  if (!usuario) return null;

  const enlaces = MENU[usuario.rol].map((m) => (
    <NavLink
      key={m.a}
      to={m.a}
      onClick={() => setAbierto(false)}
      className={({ isActive }) =>
        `block rounded-md px-3 py-2 text-sm font-medium ${isActive ? "bg-marca-700 text-white" : "text-marca-50 hover:bg-marca-700/60"}`
      }
    >
      {m.texto}
    </NavLink>
  ));

  return (
    <div className="min-h-screen">
      <header className="bg-marca-800 text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <div className="flex-1">
            <p className="text-sm font-semibold leading-tight">Prácticas Profesionales</p>
            <p className="text-xs text-marca-100">Universidad de Pamplona</p>
          </div>
          <nav className="hidden gap-1 md:flex">{enlaces}</nav>
          <Campana />
          <div className="hidden text-right md:block">
            <p className="text-sm">{usuario.nombre}</p>
            <p className="text-xs text-marca-100">{NOMBRE_ROL[usuario.rol]}</p>
          </div>
          <button
            className="hidden rounded-md px-3 py-2 text-sm text-marca-50 ring-1 ring-marca-600 hover:bg-marca-700 md:block"
            onClick={async () => {
              await cerrar();
              navegar("/ingresar");
            }}
          >
            Salir
          </button>
          <button className="rounded-md p-2 ring-1 ring-marca-600 md:hidden" onClick={() => setAbierto(!abierto)} aria-label="Menú">
            ☰
          </button>
        </div>
        {abierto && (
          <nav className="space-y-1 border-t border-marca-700 px-4 py-3 md:hidden">
            {enlaces}
            <button
              className="block w-full rounded-md px-3 py-2 text-left text-sm text-marca-50 hover:bg-marca-700/60"
              onClick={async () => {
                await cerrar();
                navegar("/ingresar");
              }}
            >
              Salir ({usuario.nombre})
            </button>
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
