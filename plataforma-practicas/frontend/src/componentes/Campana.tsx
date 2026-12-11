// HU-15 / RF-18: avisos dentro de la plataforma. La campana muestra cuántos avisos no se
// han leído y los revisa cada minuto sin contar como actividad (no alarga la sesión).
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { fechaHora, type Notificacion } from "../tipos";

const CADA_MS = 60_000;

export function Campana() {
  const navegar = useNavigate();
  const [abierta, setAbierta] = useState(false);
  const [datos, setDatos] = useState<{ noLeidas: number; avisos: Notificacion[] }>({ noLeidas: 0, avisos: [] });
  const caja = useRef<HTMLDivElement>(null);

  const cargar = useCallback(() => {
    api
      .getSegundoPlano<{ noLeidas: number; avisos: Notificacion[] }>("/notificaciones")
      .then(setDatos)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    cargar();
    const intervalo = setInterval(cargar, CADA_MS);
    return () => clearInterval(intervalo);
  }, [cargar]);

  // Cierra la lista al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent) => caja.current && !caja.current.contains(e.target as Node) && setAbierta(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierta]);

  const abrirAviso = async (a: Notificacion) => {
    setAbierta(false);
    if (!a.leidaEn) await api.patch(`/notificaciones/${a.id}/leida`).catch(() => undefined);
    cargar();
    if (a.enlace) navegar(a.enlace);
  };

  const leerTodas = async () => {
    await api.post("/notificaciones/leer-todas").catch(() => undefined);
    cargar();
  };

  return (
    <div className="relative" ref={caja}>
      <button
        className="relative rounded-md p-2 text-marca-50 ring-1 ring-marca-600 hover:bg-marca-700"
        onClick={() => {
          if (!abierta) cargar();
          setAbierta(!abierta);
        }}
        aria-label={datos.noLeidas ? `Avisos: ${datos.noLeidas} sin leer` : "Avisos"}
        aria-expanded={abierta}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {datos.noLeidas > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-xs font-semibold leading-5 text-white">
            {datos.noLeidas > 9 ? "9+" : datos.noLeidas}
          </span>
        )}
      </button>

      {abierta && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-lg bg-white text-slate-800 shadow-xl ring-1 ring-slate-200">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <p className="text-sm font-semibold">Avisos</p>
            {datos.noLeidas > 0 && (
              <button className="text-xs text-marca-600 underline" onClick={leerTodas}>
                Marcar todos como leídos
              </button>
            )}
          </div>
          {datos.avisos.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">No tiene avisos.</p>
          ) : (
            <ul className="max-h-96 divide-y overflow-y-auto">
              {datos.avisos.map((a) => (
                <li key={a.id}>
                  <button className={`block w-full px-4 py-3 text-left hover:bg-slate-50 ${a.leidaEn ? "" : "bg-marca-50/60"}`} onClick={() => abrirAviso(a)}>
                    <p className="flex items-start gap-2 text-sm font-medium">
                      {!a.leidaEn && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-marca-600" aria-label="Sin leer" />}
                      {a.titulo}
                    </p>
                    <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-xs text-slate-600">{a.mensaje}</p>
                    <p className="mt-1 text-xs text-slate-400">{fechaHora(a.creadoEn)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
