// Cliente de la API. Guarda el token, lo renueva con la cabecera X-Token-Renovado
// (sesión deslizante de 30 minutos, RNF-01) y avisa cuando la sesión expira.

const CLAVE_TOKEN = "practicas.token";

export class ErrorApi extends Error {
  estado: number;
  detalles?: unknown;
  constructor(estado: number, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.estado = estado;
    this.detalles = detalles;
  }

  /** Mensaje con el detalle de cada campo o requisito que falló. */
  get completo() {
    if (!Array.isArray(this.detalles) || this.detalles.length === 0) return this.message;
    const items = this.detalles.map((d) => (typeof d === "string" ? d : `${d.campo}: ${d.mensaje}`));
    return `${this.message}: ${items.join("; ")}`;
  }
}

export const tokenGuardado = () => localStorage.getItem(CLAVE_TOKEN);
export const guardarToken = (t: string | null) => (t ? localStorage.setItem(CLAVE_TOKEN, t) : localStorage.removeItem(CLAVE_TOKEN));

async function peticion<T>(metodo: string, ruta: string, cuerpo?: unknown, segundoPlano = false): Promise<T> {
  const cabeceras: Record<string, string> = {};
  const token = tokenGuardado();
  if (token) cabeceras.Authorization = `Bearer ${token}`;
  // Las consultas automáticas no renuevan la sesión (ver middleware autenticar).
  if (segundoPlano) cabeceras["X-Segundo-Plano"] = "1";
  const esFormulario = cuerpo instanceof FormData;
  if (cuerpo !== undefined && !esFormulario) cabeceras["Content-Type"] = "application/json";

  const r = await fetch(`/api${ruta}`, {
    method: metodo,
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : esFormulario ? cuerpo : JSON.stringify(cuerpo),
  });

  const renovado = r.headers.get("X-Token-Renovado");
  if (renovado) guardarToken(renovado);

  if (r.status === 401 && token) {
    guardarToken(null);
    window.dispatchEvent(new Event("sesion-expirada"));
  }
  if (r.status === 204) return undefined as T;
  const datos = r.headers.get("Content-Type")?.includes("application/json") ? await r.json() : null;
  if (!r.ok) throw new ErrorApi(r.status, datos?.error ?? "Error de comunicación con el servidor", datos?.detalles);
  return datos as T;
}

export const api = {
  get: <T>(ruta: string) => peticion<T>("GET", ruta),
  /** GET que no cuenta como actividad del usuario (no renueva el token). */
  getSegundoPlano: <T>(ruta: string) => peticion<T>("GET", ruta, undefined, true),
  post: <T>(ruta: string, cuerpo?: unknown) => peticion<T>("POST", ruta, cuerpo ?? {}),
  put: <T>(ruta: string, cuerpo?: unknown) => peticion<T>("PUT", ruta, cuerpo ?? {}),
  patch: <T>(ruta: string, cuerpo?: unknown) => peticion<T>("PATCH", ruta, cuerpo ?? {}),
};

/** Abre un PDF protegido en una pestaña nueva (las rutas de archivos exigen token). */
export async function abrirPdf(ruta: string) {
  const r = await fetch(`/api${ruta}`, { headers: { Authorization: `Bearer ${tokenGuardado()}` } });
  if (!r.ok) {
    const datos = await r.json().catch(() => null);
    throw new ErrorApi(r.status, datos?.error ?? "No se pudo abrir el archivo");
  }
  const url = URL.createObjectURL(await r.blob());
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Descarga un archivo protegido con el nombre que propone el servidor (HU-18). */
export async function descargar(ruta: string) {
  const r = await fetch(`/api${ruta}`, { headers: { Authorization: `Bearer ${tokenGuardado()}` } });
  const renovado = r.headers.get("X-Token-Renovado");
  if (renovado) guardarToken(renovado);
  if (!r.ok) {
    const datos = await r.json().catch(() => null);
    throw new ErrorApi(r.status, datos?.error ?? "No se pudo descargar el archivo");
  }
  const nombre = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? "reporte";
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Convierte un objeto en query string omitiendo los valores vacíos. */
export function consulta(filtros: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
