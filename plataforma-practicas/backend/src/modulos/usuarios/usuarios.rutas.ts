import { Prisma } from "@prisma/client";
import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { registrarBitacora } from "../../lib/bitacora";
import { conflicto, invalido, noEncontrado, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { correo, idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { enviarBienvenida, hashContrasena } from "../auth/auth.servicio";

// HU-03 / RF-03: administración de cuentas, solo para coordinación.
export const usuariosRutas = Router();
usuariosRutas.use(autenticar, autorizar("COORDINADOR"));

const datosAcademicos = {
  codigo: z.string().trim().min(3),
  programaId: z.coerce.number().int().positive(),
  creditos: z.coerce.number().int().min(0).max(250),
  promedio: z.coerce.number().min(0).max(5),
};

const esquemaCrear = z.discriminatedUnion("rol", [
  z.object({ rol: z.literal("ESTUDIANTE"), nombre: z.string().trim().min(3), correo, ...datosAcademicos }),
  z.object({ rol: z.literal("COORDINADOR"), nombre: z.string().trim().min(3), correo }),
  z.object({
    rol: z.literal("EMPRESA"),
    nombre: z.string().trim().min(3),
    correo,
    empresaId: z.coerce.number().int().positive(),
    cargo: z.string().trim().min(2),
    esTutor: z.boolean().default(true),
  }),
]);

const seleccion = {
  id: true,
  correo: true,
  nombre: true,
  rol: true,
  activo: true,
  creadoEn: true,
  estudiante: {
    select: { codigo: true, creditos: true, promedio: true, semestre: true, programa: { select: { id: true, nombre: true } } },
  },
  usuarioEmpresa: { select: { cargo: true, esTutor: true, empresa: { select: { id: true, razonSocial: true } } } },
} satisfies Prisma.UsuarioSelect;

usuariosRutas.get(
  "/",
  ruta(async (req, res) => {
    const filtros = validar(
      z.object({
        rol: z.enum(["ESTUDIANTE", "EMPRESA", "COORDINADOR"]).optional(),
        activo: z.enum(["true", "false"]).optional(),
        q: z.string().trim().optional(),
      }),
      req.query,
    );
    const usuarios = await prisma.usuario.findMany({
      where: {
        rol: filtros.rol,
        activo: filtros.activo === undefined ? undefined : filtros.activo === "true",
        OR: filtros.q
          ? [
              { nombre: { contains: filtros.q, mode: "insensitive" } },
              { correo: { contains: filtros.q, mode: "insensitive" } },
              { estudiante: { codigo: { contains: filtros.q } } },
            ]
          : undefined,
      },
      select: seleccion,
      orderBy: { nombre: "asc" },
    });
    res.json(usuarios);
  }),
);

usuariosRutas.post(
  "/",
  ruta(async (req, res) => {
    const datos = validar(esquemaCrear, req.body);
    // Contraseña aleatoria que nadie conoce: el usuario define la suya con el enlace de bienvenida.
    const contrasenaHash = await hashContrasena(crypto.randomBytes(24).toString("hex"));

    if (datos.rol === "ESTUDIANTE" && !(await prisma.programa.findUnique({ where: { id: datos.programaId } }))) {
      throw invalido("El programa no existe");
    }
    if (datos.rol === "EMPRESA" && !(await prisma.empresa.findUnique({ where: { id: datos.empresaId } }))) {
      throw invalido("La empresa no existe");
    }

    const usuario = await prisma.usuario.create({
      data: {
        correo: datos.correo,
        nombre: datos.nombre,
        rol: datos.rol,
        contrasenaHash,
        estudiante:
          datos.rol === "ESTUDIANTE"
            ? { create: { codigo: datos.codigo, programaId: datos.programaId, creditos: datos.creditos, promedio: datos.promedio } }
            : undefined,
        coordinador: datos.rol === "COORDINADOR" ? { create: {} } : undefined,
        usuarioEmpresa:
          datos.rol === "EMPRESA"
            ? { create: { empresaId: datos.empresaId, cargo: datos.cargo, esTutor: datos.esTutor } }
            : undefined,
      },
      select: seleccion,
    });
    await registrarBitacora({
      usuarioId: req.usuario!.id,
      accion: "CREA_USUARIO",
      entidad: "Usuario",
      entidadId: usuario.id,
      detalle: { rol: datos.rol },
    });
    await enviarBienvenida(usuario);
    res.status(201).json(usuario);
  }),
);

usuariosRutas.get(
  "/:id",
  ruta(async (req, res) => {
    const usuario = await prisma.usuario.findUnique({ where: { id: idParam(req.params.id) }, select: seleccion });
    if (!usuario) throw noEncontrado("Usuario");
    res.json(usuario);
  }),
);

// Edita datos básicos y académicos. El rol no se puede cambiar: cada usuario tiene uno solo.
usuariosRutas.patch(
  "/:id",
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const datos = validar(
      z.object({
        nombre: z.string().trim().min(3).optional(),
        codigo: datosAcademicos.codigo.optional(),
        programaId: datosAcademicos.programaId.optional(),
        creditos: datosAcademicos.creditos.optional(),
        promedio: datosAcademicos.promedio.optional(),
        cargo: z.string().trim().min(2).optional(),
        esTutor: z.boolean().optional(),
      }),
      req.body,
    );
    const actual = await prisma.usuario.findUnique({ where: { id } });
    if (!actual) throw noEncontrado("Usuario");

    const { nombre, cargo, esTutor, ...academicos } = datos;
    const usuario = await prisma.usuario.update({
      where: { id },
      data: {
        nombre,
        estudiante: actual.rol === "ESTUDIANTE" && Object.keys(academicos).length ? { update: academicos } : undefined,
        usuarioEmpresa:
          actual.rol === "EMPRESA" && (cargo !== undefined || esTutor !== undefined) ? { update: { cargo, esTutor } } : undefined,
      },
      select: seleccion,
    });
    await registrarBitacora({ usuarioId: req.usuario!.id, accion: "EDITA_USUARIO", entidad: "Usuario", entidadId: id, detalle: datos });
    res.json(usuario);
  }),
);

usuariosRutas.patch(
  "/:id/estado",
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const { activo } = validar(z.object({ activo: z.boolean() }), req.body);
    if (id === req.usuario!.id && !activo) throw conflicto("No puede desactivar su propia cuenta");
    if (!(await prisma.usuario.findUnique({ where: { id } }))) throw noEncontrado("Usuario");

    const usuario = await prisma.usuario.update({ where: { id }, data: { activo }, select: seleccion });
    await registrarBitacora({
      usuarioId: req.usuario!.id,
      accion: activo ? "ACTIVA_USUARIO" : "DESACTIVA_USUARIO",
      entidad: "Usuario",
      entidadId: id,
    });
    res.json(usuario);
  }),
);
