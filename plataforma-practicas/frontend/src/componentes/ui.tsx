// Componentes básicos de interfaz compartidos por los tres paneles.
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { ErrorApi } from "../api";
import { NOMBRE_ESTADO, type EstadoPostulacion } from "../tipos";

const variantes = {
  primario: "bg-marca-600 text-white hover:bg-marca-700 disabled:bg-slate-300",
  secundario: "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:text-slate-400",
  peligro: "bg-white text-red-700 ring-1 ring-red-300 hover:bg-red-50",
  exito: "bg-emerald-600 text-white hover:bg-emerald-700",
};

export function Boton({ variante = "primario", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: keyof typeof variantes }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1 rounded-md px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${variantes[variante]} ${className}`}
    />
  );
}

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

const claseEntrada = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-marca-600 focus:outline-none focus:ring-2 focus:ring-marca-100";

export const Entrada = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${claseEntrada} ${p.className ?? ""}`} />;
export const Selector = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${claseEntrada} ${p.className ?? ""}`} />;
export const AreaTexto = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={`${claseEntrada} ${p.className ?? ""}`} />;

/**
 * Selector de archivo propio: en lugar del control nativo ("Seleccionar archivo  nombre.pdf")
 * muestra solo el nombre del archivo elegido, o una invitación a elegirlo si aún no hay ninguno.
 * Dentro de <Campo> ya hay una etiqueta; fuera de él, pase `etiqueta` y se muestra encima.
 */
export function SelectorArchivo({ etiqueta, className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { etiqueta?: string }) {
  const [nombre, setNombre] = useState("");
  const entrada = useRef<HTMLInputElement>(null);

  // form.reset() no dispara "change": se limpia el nombre al reiniciar el formulario.
  useEffect(() => {
    const form = entrada.current?.form;
    if (!form) return;
    const limpiar = () => setNombre("");
    form.addEventListener("reset", limpiar);
    return () => form.removeEventListener("reset", limpiar);
  }, []);

  const control = (
    <span className={`relative block ${className}`}>
      <input
        {...props}
        ref={entrada}
        type="file"
        className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(e) => {
          setNombre(e.target.files?.[0]?.name ?? "");
          props.onChange?.(e);
        }}
      />
      <span
        className={`flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm peer-focus-visible:border-marca-600 peer-focus-visible:ring-2 peer-focus-visible:ring-marca-100 ${
          nombre ? "border-marca-600 bg-marca-50 text-slate-800" : "border-slate-300 bg-white text-slate-500 peer-hover:border-marca-600"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
        <span className="truncate">{nombre || "Elegir archivo PDF…"}</span>
      </span>
    </span>
  );

  if (!etiqueta) return control;
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block font-medium text-slate-700">{etiqueta}</span>
      {control}
    </label>
  );
}

export function Tarjeta({ titulo, acciones, children, className = "" }: { titulo?: ReactNode; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-5 shadow-sm ${className}`}>
      {(titulo || acciones) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {titulo && <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>}
          {acciones}
        </div>
      )}
      {children}
    </section>
  );
}

export function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold text-slate-900">{children}</h1>
      {sub && <p className="mt-1 text-sm text-slate-600">{sub}</p>}
    </div>
  );
}

const coloresInsignia: Record<string, string> = {
  gris: "bg-slate-100 text-slate-700",
  azul: "bg-marca-50 text-marca-700",
  verde: "bg-emerald-50 text-emerald-700",
  ambar: "bg-amber-50 text-amber-800",
  rojo: "bg-red-50 text-red-700",
};

export function Insignia({ color = "gris", children }: { color?: keyof typeof coloresInsignia; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${coloresInsignia[color]}`}>{children}</span>;
}

const colorEstado: Record<EstadoPostulacion, keyof typeof coloresInsignia> = {
  POSTULADO: "gris",
  EN_REVISION: "ambar",
  PRESELECCIONADO: "azul",
  ACEPTADO: "verde",
  EN_EJECUCION: "verde",
  EN_EVALUACION: "azul",
  FINALIZADA: "verde",
  CERRADA: "rojo",
};

export const InsigniaEstado = ({ estado }: { estado: EstadoPostulacion }) => <Insignia color={colorEstado[estado]}>{NOMBRE_ESTADO[estado]}</Insignia>;

export function Aviso({ tipo = "error", children }: { tipo?: "error" | "exito" | "info"; children: ReactNode }) {
  if (!children) return null;
  const c = { error: "border-red-200 bg-red-50 text-red-800", exito: "border-emerald-200 bg-emerald-50 text-emerald-800", info: "border-marca-100 bg-marca-50 text-marca-800" }[tipo];
  return (
    <div role={tipo === "error" ? "alert" : "status"} className={`rounded-md border px-3 py-2 text-sm ${c}`}>
      {children}
    </div>
  );
}

export function Modal({ titulo, abierto, alCerrar, children }: { titulo: string; abierto: boolean; alCerrar: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    if (abierto) window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [abierto, alCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:items-center" onClick={alCerrar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="w-full max-w-lg rounded-lg bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{titulo}</h2>
          <button onClick={alCerrar} className="text-slate-400 hover:text-slate-700" aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Vacio({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">{children}</p>;
}

export const mensajeError = (e: unknown) => (e instanceof ErrorApi ? e.completo : "No se pudo completar la acción");

/** Carga datos de la API y expone recargar(); centraliza el manejo de carga y error. */
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[] = []) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let vigente = true;
    cargar()
      .then((d) => vigente && (setDatos(d), setError("")))
      .catch((e) => vigente && setError(mensajeError(e)));
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);
  return { datos, error, recargar: () => setVersion((v) => v + 1) };
}

/** Pide un texto obligatorio (causa u observaciones) antes de confirmar una acción. */
export function DialogoCausa({
  titulo,
  etiqueta,
  abierto,
  alCerrar,
  alConfirmar,
}: {
  titulo: string;
  etiqueta: string;
  abierto: boolean;
  alCerrar: () => void;
  alConfirmar: (texto: string) => Promise<void>;
}) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    if (abierto) {
      setTexto("");
      setError("");
    }
  }, [abierto]);
  return (
    <Modal titulo={titulo} abierto={abierto} alCerrar={alCerrar}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setEnviando(true);
          try {
            await alConfirmar(texto.trim());
            alCerrar();
          } catch (err) {
            setError(mensajeError(err));
          } finally {
            setEnviando(false);
          }
        }}
      >
        <Campo etiqueta={etiqueta}>
          <AreaTexto required minLength={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </Campo>
        <Aviso>{error}</Aviso>
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="secundario" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={enviando}>
            Confirmar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
