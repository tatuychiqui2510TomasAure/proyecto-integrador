import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, guardarToken, tokenGuardado } from "./api";
import type { UsuarioSesion } from "./tipos";

interface ContextoSesion {
  usuario: UsuarioSesion | null;
  cargando: boolean;
  avisoExpirada: boolean;
  iniciar: (correo: string, contrasena: string) => Promise<UsuarioSesion>;
  cerrar: () => Promise<void>;
  recargar: () => Promise<void>;
}

const Contexto = createContext<ContextoSesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [avisoExpirada, setAvisoExpirada] = useState(false);

  const recargar = useCallback(async () => {
    if (!tokenGuardado()) {
      setUsuario(null);
      return;
    }
    try {
      setUsuario(await api.get<UsuarioSesion>("/auth/yo"));
    } catch {
      setUsuario(null);
    }
  }, []);

  useEffect(() => {
    recargar().finally(() => setCargando(false));
    // El cliente de la API dispara este evento cuando el servidor responde 401.
    const alExpirar = () => {
      setUsuario(null);
      setAvisoExpirada(true);
    };
    window.addEventListener("sesion-expirada", alExpirar);
    return () => window.removeEventListener("sesion-expirada", alExpirar);
  }, [recargar]);

  const iniciar = async (correo: string, contrasena: string) => {
    const r = await api.post<{ token: string; usuario: UsuarioSesion }>("/auth/login", { correo, contrasena });
    guardarToken(r.token);
    setUsuario(r.usuario);
    setAvisoExpirada(false);
    return r.usuario;
  };

  const cerrar = async () => {
    await api.post("/auth/logout").catch(() => undefined);
    guardarToken(null);
    setUsuario(null);
  };

  return <Contexto.Provider value={{ usuario, cargando, avisoExpirada, iniciar, cerrar, recargar }}>{children}</Contexto.Provider>;
}

export function useSesion() {
  const c = useContext(Contexto);
  if (!c) throw new Error("useSesion debe usarse dentro de ProveedorSesion");
  return c;
}
