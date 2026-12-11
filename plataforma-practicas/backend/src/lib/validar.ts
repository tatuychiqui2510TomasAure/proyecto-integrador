import { z } from "zod";
import { invalido } from "./errores";

/** Valida datos de entrada con un esquema zod y lanza 400 con los campos que fallaron. */
export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> {
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const campos = r.error.issues.map((i) => ({ campo: i.path.join("."), mensaje: i.message }));
    throw invalido("Datos inválidos", campos);
  }
  return r.data;
}

export const idParam = (valor: string) => {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw invalido("Identificador inválido");
  return id;
};

/** Política mínima de contraseñas: 8 caracteres con al menos una letra y un número. */
export const contrasenaSegura = z
  .string()
  .min(8, "Mínimo 8 caracteres")
  .max(72, "Máximo 72 caracteres")
  .regex(/[A-Za-z]/, "Debe tener al menos una letra")
  .regex(/\d/, "Debe tener al menos un número");

export const correo = z.string().trim().toLowerCase().email("Correo no válido");
