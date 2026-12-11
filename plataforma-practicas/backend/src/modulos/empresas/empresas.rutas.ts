import { Router } from "express";
import { z } from "zod";
import { registrarBitacora } from "../../lib/bitacora";
import { avisar } from "../../lib/avisos";
import { correosCoordinacion } from "../../lib/correo";
import { conflicto, invalido, noEncontrado, prohibido, ruta } from "../../lib/errores";
import { prisma } from "../../lib/prisma";
import { contrasenaSegura, correo, idParam, validar } from "../../lib/validar";
import { autenticar, autorizar } from "../../middlewares/autenticacion";
import { hashContrasena } from "../auth/auth.servicio";

export const empresasRutas = Router();

const esquemaRegistro = z.object({
  empresa: z.object({
    nit: z.string().trim().regex(/^\d{6,10}-?\d?$/, "NIT no válido (ej. 900123456-7)"),
    razonSocial: z.string().trim().min(3),
    sector: z.enum(["PUBLICO", "PRIVADO", "ONG", "OTRO"]),
    direccion: z.string().trim().min(5),
    telefono: z.string().trim().regex(/^[0-9+ ]{7,15}$/, "Teléfono no válido"),
  }),
  representante: z.object({
    nombre: z.string().trim().min(3),
    correo,
    cargo: z.string().trim().min(2),
    contrasena: contrasenaSegura,
  }),
  // RNF-06: sin aceptar la política de tratamiento de datos no se registra.
  aceptaPolitica: z.literal(true, { error: "Debe aceptar la política de tratamiento de datos" }),
});

/** HU-05 / RF-05: solicitud pública de registro. La empresa queda PENDIENTE. */
empresasRutas.post(
  "/",
  ruta(async (req, res) => {
    const { empresa, representante } = validar(esquemaRegistro, req.body);
    if (await prisma.empresa.findUnique({ where: { nit: empresa.nit } })) throw conflicto("Ya existe una empresa con ese NIT");
    if (await prisma.usuario.findUnique({ where: { correo: representante.correo } })) throw conflicto("Ese correo ya está registrado");

    const contrasenaHash = await hashContrasena(representante.contrasena);
    const creada = await prisma.$transaction(async (tx) => {
      const e = await tx.empresa.create({ data: empresa });
      const u = await tx.usuario.create({
        data: {
          correo: representante.correo,
          nombre: representante.nombre,
          rol: "EMPRESA",
          contrasenaHash,
          aceptaPolitica: new Date(),
          usuarioEmpresa: { create: { empresaId: e.id, cargo: representante.cargo, esTutor: true } },
        },
      });
      await registrarBitacora({ usuarioId: u.id, accion: "SOLICITA_REGISTRO_EMPRESA", entidad: "Empresa", entidadId: e.id }, tx);
      return e;
    });

    await avisar(await correosCoordinacion(), {
      asunto: `Nueva solicitud de registro: ${creada.razonSocial}`,
      texto: `La empresa ${creada.razonSocial} (NIT ${creada.nit}) solicitó su registro en la plataforma. Revísela en el panel de empresas.`,
      enlaces: { COORDINADOR: "/coordinacion/empresas" },
    });
    res.status(201).json({ ...creada, mensaje: "Solicitud enviada. Coordinación revisará el registro y le avisará por correo." });
  }),
);

empresasRutas.use(autenticar);

/** Coordinación ve todas (con filtro por estado); una empresa solo ve la suya. */
empresasRutas.get(
  "/",
  autorizar("COORDINADOR"),
  ruta(async (req, res) => {
    const { estado, q } = validar(
      z.object({ estado: z.enum(["PENDIENTE", "APROBADA", "RECHAZADA"]).optional(), q: z.string().trim().optional() }),
      req.query,
    );
    const empresas = await prisma.empresa.findMany({
      where: {
        estado,
        OR: q ? [{ razonSocial: { contains: q, mode: "insensitive" } }, { nit: { contains: q } }] : undefined,
      },
      include: {
        usuarios: { include: { usuario: { select: { nombre: true, correo: true } } } },
        convenios: { orderBy: { fechaFin: "desc" }, take: 1 },
      },
      orderBy: { creadoEn: "desc" },
    });
    res.json(empresas);
  }),
);

empresasRutas.get(
  "/:id",
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const u = req.usuario!;
    if (u.rol === "ESTUDIANTE" || (u.rol === "EMPRESA" && u.empresaId !== id)) throw prohibido();
    const empresa = await prisma.empresa.findUnique({
      where: { id },
      include: {
        usuarios: { include: { usuario: { select: { id: true, nombre: true, correo: true, activo: true } } } },
        convenios: { orderBy: { fechaFin: "desc" } },
      },
    });
    if (!empresa) throw noEncontrado("Empresa");
    res.json(empresa);
  }),
);

/** HU-06 / RF-06: aprobar o rechazar. El rechazo exige causa y ambos avisan por correo. */
empresasRutas.patch(
  "/:id/estado",
  autorizar("COORDINADOR"),
  ruta(async (req, res) => {
    const id = idParam(req.params.id);
    const datos = validar(
      z.object({ estado: z.enum(["APROBADA", "RECHAZADA"]), causa: z.string().trim().min(5).optional() }),
      req.body,
    );
    if (datos.estado === "RECHAZADA" && !datos.causa) throw invalido("Debe indicar la causa del rechazo");

    const actual = await prisma.empresa.findUnique({
      where: { id },
      include: { usuarios: { include: { usuario: { select: { correo: true } } } } },
    });
    if (!actual) throw noEncontrado("Empresa");
    if (actual.estado === datos.estado) throw conflicto(`La empresa ya está ${datos.estado.toLowerCase()}`);

    const empresa = await prisma.empresa.update({
      where: { id },
      data: { estado: datos.estado, causaRechazo: datos.estado === "RECHAZADA" ? datos.causa : null },
    });
    await registrarBitacora({
      usuarioId: req.usuario!.id,
      accion: datos.estado === "APROBADA" ? "APRUEBA_EMPRESA" : "RECHAZA_EMPRESA",
      entidad: "Empresa",
      entidadId: id,
      detalle: { anterior: actual.estado, causa: datos.causa ?? null },
    });

    const texto =
      datos.estado === "APROBADA"
        ? `El registro de ${empresa.razonSocial} fue aprobado. Cuando el convenio con la universidad esté vigente podrá publicar ofertas de práctica.`
        : `El registro de ${empresa.razonSocial} fue rechazado.\nCausa: ${datos.causa}\n\nPuede comunicarse con coordinación de prácticas para más información.`;
    await avisar(actual.usuarios.map((x) => x.usuario.correo), {
      asunto: `Registro de empresa ${datos.estado === "APROBADA" ? "aprobado" : "rechazado"}`,
      texto,
      enlaces: { EMPRESA: "/empresa/datos" },
    });
    res.json(empresa);
  }),
);
