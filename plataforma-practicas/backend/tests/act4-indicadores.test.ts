// Actividad 4 · HU-17 y HU-18: panel de indicadores Ind-01 a Ind-04 (RF-22) y su exportación (RF-23).
import type { EstadoPostulacion } from "@prisma/client";
import ExcelJS from "exceljs";
import { periodoDe, rangoPeriodo } from "../src/modulos/reportes/indicadores";
import { api, auth, crearCoordinador, crearEmpresa, crearEstudiante, crearOferta, crearPrograma, limpiarBD, prisma } from "./helpers";

afterAll(() => prisma.$disconnect());

const DIA = 86_400_000;
const haceDias = (d: number) => new Date(Date.now() - d * DIA);

describe("HU-17 Periodos académicos (unitaria)", () => {
  test("el semestre 1 va de enero a junio y el 2 de julio a diciembre", () => {
    expect(rangoPeriodo("2026-1")).toEqual({ desde: new Date("2026-01-01T00:00:00Z"), hasta: new Date("2026-07-01T00:00:00Z") });
    expect(rangoPeriodo("2026-2")).toEqual({ desde: new Date("2026-07-01T00:00:00Z"), hasta: new Date("2027-01-01T00:00:00Z") });
    expect(periodoDe(new Date("2026-06-30T12:00:00Z"))).toBe("2026-1");
    expect(periodoDe(new Date("2026-11-25T12:00:00Z"))).toBe("2026-2");
  });
});

describe("HU-17 Indicadores del panel", () => {
  let coord: string;
  let coordId: number;
  let empresa: { id: number; token: string };
  let empresaId2: number;
  let sistemas: number;
  let industrial: number;

  /** Crea una postulación con su historial y, si se indica, su práctica con documentos y evaluaciones. */
  async function caso(o: {
    programaId: number;
    empresaId?: number;
    fecha: Date;
    estado: EstadoPostulacion;
    cambios?: { nuevo: EstadoPostulacion; dias: number; por?: "coord" | "estudiante" }[];
    documentos?: ("PLAN_TRABAJO" | "INFORME_AVANCE" | "INFORME_FINAL")[];
    evaluaciones?: { tipo: "EMPRESA" | "COORDINACION"; dias: number }[];
    nota?: number;
  }) {
    const est = await crearEstudiante(o.programaId);
    const oferta = await crearOferta(o.empresaId ?? empresa.id, o.programaId);
    const p = await prisma.postulacion.create({ data: { estudianteId: est.id, ofertaId: oferta.id, estado: o.estado, fecha: o.fecha, hojaVidaRuta: "ejemplos/cv.pdf" } });
    let anterior: EstadoPostulacion = "POSTULADO";
    await prisma.historialEstado.create({ data: { postulacionId: p.id, nuevo: "POSTULADO", usuarioId: est.id, fechaHora: o.fecha } });
    for (const c of o.cambios ?? []) {
      await prisma.historialEstado.create({
        data: { postulacionId: p.id, anterior, nuevo: c.nuevo, usuarioId: c.por === "estudiante" ? est.id : coordId, fechaHora: new Date(o.fecha.getTime() + c.dias * DIA) },
      });
      anterior = c.nuevo;
    }
    if (o.documentos || o.evaluaciones) {
      const practica = await prisma.practica.create({ data: { postulacionId: p.id, notaFinal: o.nota } });
      for (const tipo of o.documentos ?? []) await prisma.documento.create({ data: { practicaId: practica.id, tipo, estado: "APROBADO", archivoRuta: "x.pdf" } });
      for (const e of o.evaluaciones ?? []) {
        await prisma.evaluacion.create({
          data: { practicaId: practica.id, tipo: e.tipo, evaluadorId: coordId, criterios: {}, nota: 4, creadoEn: new Date(o.fecha.getTime() + e.dias * DIA) },
        });
      }
    }
    return p.id;
  }

  const resumen = (q = "", t = coord) => api().get(`/api/reportes/resumen${q}`).set(auth(t));

  beforeAll(async () => {
    await limpiarBD();
    coord = await crearCoordinador();
    coordId = (await prisma.usuario.findFirstOrThrow({ where: { rol: "COORDINADOR" } })).id;
    sistemas = (await crearPrograma()).id;
    industrial = (await crearPrograma("Ingeniería Industrial")).id;
    empresa = await crearEmpresa();
    empresaId2 = (await crearEmpresa({ convenio: false })).id;
    await crearEmpresa({ estado: "PENDIENTE" });

    // Práctica completa: respondida a los 2 días, 5 de 5 formatos, empresa evaluó a los 5 días de entrar a evaluación.
    await caso({
      programaId: sistemas,
      fecha: haceDias(60),
      estado: "FINALIZADA",
      cambios: [
        { nuevo: "EN_REVISION", dias: 2 },
        { nuevo: "PRESELECCIONADO", dias: 3 },
        { nuevo: "ACEPTADO", dias: 4 },
        { nuevo: "EN_EJECUCION", dias: 5 },
        { nuevo: "EN_EVALUACION", dias: 40 },
        { nuevo: "FINALIZADA", dias: 46 },
      ],
      documentos: ["PLAN_TRABAJO", "INFORME_AVANCE", "INFORME_FINAL"],
      evaluaciones: [{ tipo: "EMPRESA", dias: 45 }, { tipo: "COORDINACION", dias: 46 }],
      nota: 4.2,
    });
    // En ejecución con plan aprobado (1 de 1); respondida a los 4 días.
    await caso({
      programaId: sistemas,
      fecha: haceDias(30),
      estado: "EN_EJECUCION",
      cambios: [{ nuevo: "EN_REVISION", dias: 4 }, { nuevo: "PRESELECCIONADO", dias: 5 }, { nuevo: "ACEPTADO", dias: 6 }, { nuevo: "EN_EJECUCION", dias: 8 }],
      documentos: ["PLAN_TRABAJO"],
    });
    // Aceptada sin plan (0 de 1); respondida a los 3 días; empresa sin convenio.
    await caso({
      programaId: industrial,
      empresaId: empresaId2,
      fecha: haceDias(20),
      estado: "ACEPTADO",
      cambios: [{ nuevo: "EN_REVISION", dias: 3 }, { nuevo: "PRESELECCIONADO", dias: 4 }, { nuevo: "ACEPTADO", dias: 5 }],
      documentos: [],
    });
    // En evaluación hace 20 días sin rúbrica de la empresa: fuera de plazo (y 3 de 3 formatos).
    await caso({
      programaId: industrial,
      fecha: haceDias(90),
      estado: "EN_EVALUACION",
      cambios: [{ nuevo: "EN_REVISION", dias: 1 }, { nuevo: "PRESELECCIONADO", dias: 2 }, { nuevo: "ACEPTADO", dias: 3 }, { nuevo: "EN_EJECUCION", dias: 4 }, { nuevo: "EN_EVALUACION", dias: 70 }],
      documentos: ["PLAN_TRABAJO", "INFORME_AVANCE", "INFORME_FINAL"],
    });
    // Sin respuesta todavía y un retiro del propio estudiante (no cuenta como respuesta).
    await caso({ programaId: sistemas, fecha: haceDias(1), estado: "POSTULADO" });
    await caso({ programaId: sistemas, fecha: haceDias(10), estado: "CERRADA", cambios: [{ nuevo: "CERRADA", dias: 1, por: "estudiante" }] });
    // Postulación de un periodo anterior.
    await caso({ programaId: sistemas, fecha: new Date("2025-03-10T15:00:00Z"), estado: "EN_REVISION", cambios: [{ nuevo: "EN_REVISION", dias: 20 }] });
  });

  test("solo coordinación consulta el panel", async () => {
    const est = await crearEstudiante(sistemas);
    expect((await resumen("", est.token)).status).toBe(403);
    expect((await resumen("", empresa.token)).status).toBe(403);
    expect((await api().get("/api/reportes/resumen")).status).toBe(401);
  });

  test("los filtros ofrecen periodos, programas y empresas aprobadas", async () => {
    const r = await api().get("/api/reportes/filtros").set(auth(coord));
    expect(r.body.periodos).toEqual(expect.arrayContaining([periodoDe(new Date()), "2025-1"]));
    expect(r.body.programas).toHaveLength(2);
    expect(r.body.empresas.length).toBeGreaterThanOrEqual(2);
  });

  test("Ind-01: formatos tramitados en la plataforma sobre los esperados por etapa", async () => {
    const r = await resumen();
    // Finalizada 5/5 + en ejecución 1/1 + aceptada 0/1 + en evaluación 3/3 = 9/10
    expect(r.body.ind01).toMatchObject({ tramitados: 9, esperados: 10, valor: 90, meta: 90 });
  });

  test("Ind-02: días hasta la primera respuesta de coordinación o empresa, frente a la línea base", async () => {
    const r = await resumen();
    // Respuestas: 2, 4, 3, 1 y 20 días (la de 2025); el retiro del estudiante no cuenta.
    expect(r.body.ind02).toMatchObject({ respondidas: 5, sinRespuesta: 1, valorDias: 6, lineaBaseDias: 10, metaDias: 4, reduccion: 40 });
  });

  test("Ind-03: empresas validadas, con convenio y ofertas publicadas", async () => {
    const r = await resumen();
    expect(r.body.ind03).toMatchObject({ empresasAprobadas: 2, empresasConConvenio: 1, empresasConOfertas: 2, ofertasPublicadas: 7, cupos: 14 });
  });

  test("Ind-04: rúbricas de la empresa registradas dentro del plazo", async () => {
    const r = await resumen();
    expect(r.body.ind04).toMatchObject({ enPlazo: 1, fueraDePlazo: 1, pendientesEnPlazo: 0, valor: 50, plazoDias: 15 });
  });

  test("el resumen cuenta postulaciones por estado y la nota promedio", async () => {
    const r = await resumen();
    expect(r.body.resumen).toMatchObject({ postulaciones: 7, practicas: 4, finalizadas: 1, aprobadas: 1, notaPromedio: 4.2 });
    const estados = Object.fromEntries(r.body.resumen.porEstado.map((e: { estado: string; total: number }) => [e.estado, e.total]));
    expect(estados).toMatchObject({ POSTULADO: 1, EN_REVISION: 1, ACEPTADO: 1, EN_EJECUCION: 1, EN_EVALUACION: 1, FINALIZADA: 1, CERRADA: 1 });
  });

  test("filtrar por periodo deja fuera las postulaciones de otros semestres", async () => {
    // Las postulaciones de prueba son de hace 60, 30, 20, 90, 1 y 10 días; según la fecha en
    // que corra la prueba, algunas caen en el semestre anterior.
    const actualPeriodo = periodoDe(new Date());
    const esperadas = [60, 30, 20, 90, 1, 10].filter((d) => periodoDe(haceDias(d)) === actualPeriodo).length;
    const actual = await resumen(`?periodo=${actualPeriodo}`);
    expect(actual.body.resumen.postulaciones).toBe(esperadas);
    const anterior = await resumen("?periodo=2025-1");
    expect(anterior.body.resumen.postulaciones).toBe(1);
    expect((await resumen("?periodo=2026-3")).status).toBe(400);
  });

  test("filtrar por programa y por empresa", async () => {
    const ind = await resumen(`?programaId=${industrial}`);
    expect(ind.body.resumen.postulaciones).toBe(2);
    expect(ind.body.porPrograma).toEqual([expect.objectContaining({ nombre: "Ingeniería Industrial", postulaciones: 2, practicas: 2 })]);
    const emp = await resumen(`?empresaId=${empresaId2}`);
    expect(emp.body.resumen.postulaciones).toBe(1);
    expect(emp.body.ind03).toMatchObject({ empresasAprobadas: 1, empresasConConvenio: 0 });
  });

  describe("HU-18 Exportar a Excel y PDF", () => {
    const exportar = (q: string, t = coord) =>
      api()
        .get(`/api/reportes/exportar${q}`)
        .set(auth(t))
        .buffer(true)
        .parse((res, cb) => {
          const partes: Buffer[] = [];
          res.on("data", (c: Buffer) => partes.push(c));
          res.on("end", () => cb(null, Buffer.concat(partes)));
        });

    const leerExcel = async (archivo: Buffer) => {
      const libro = new ExcelJS.Workbook();
      await libro.xlsx.load(archivo as unknown as ArrayBuffer);
      return libro;
    };
    const textos = (hoja: ExcelJS.Worksheet) => {
      const filas: string[][] = [];
      hoja.eachRow((r) => filas.push((r.values as unknown[]).slice(1).map((v) => (v instanceof Date ? v.toISOString() : String(v ?? "")))));
      return filas;
    };

    test("el Excel trae los indicadores, los resúmenes y el listado, con los mismos datos del panel", async () => {
      const r = await exportar("?formato=xlsx");
      expect(r.status).toBe(200);
      expect(r.headers["content-type"]).toContain("spreadsheetml");
      expect(r.headers["content-disposition"]).toMatch(/attachment; filename="reporte-practicas-todos-.*\.xlsx"/);

      const libro = await leerExcel(r.body);
      expect(libro.worksheets.map((h) => h.name)).toEqual(["Indicadores", "Por estado", "Por programa", "Por empresa", "Postulaciones"]);
      const indicadores = textos(libro.getWorksheet("Indicadores")!);
      expect(indicadores).toContainEqual(["Ind-01", "Digitalización del proceso", "90 %", "Mínimo 90 %", "Cumple", "9 de 10 formatos esperados"]);
      expect(indicadores.find((f) => f[0] === "Ind-04")?.[2]).toBe("50 %");
      const listado = textos(libro.getWorksheet("Postulaciones")!);
      expect(listado.length - 4).toBe(7); // 3 líneas de encabezado (eachRow omite la vacía) + la cabecera de la tabla
    });

    test("los filtros del panel se aplican al archivo y quedan escritos en el encabezado", async () => {
      const libro = await leerExcel((await exportar(`?formato=xlsx&programaId=${industrial}`)).body);
      const listado = textos(libro.getWorksheet("Postulaciones")!);
      expect(listado[1][0]).toContain("Programa: Ingeniería Industrial");
      expect(listado.slice(4).map((f) => f[2])).toEqual(["Ingeniería Industrial", "Ingeniería Industrial"]);
    });

    test("el PDF se genera con los mismos filtros", async () => {
      const r = await exportar(`?formato=pdf&periodo=${periodoDe(new Date())}`);
      expect(r.status).toBe(200);
      expect(r.headers["content-type"]).toBe("application/pdf");
      expect(r.body.subarray(0, 5).toString()).toBe("%PDF-");
      expect(r.headers["content-disposition"]).toContain(`reporte-practicas-${periodoDe(new Date())}-`);
    });

    test("solo coordinación exporta, el formato se valida y cada descarga queda en la bitácora", async () => {
      expect((await exportar("?formato=docx")).status).toBe(400);
      expect((await exportar("?formato=pdf", empresa.token)).status).toBe(403);
      expect(await prisma.bitacora.count({ where: { accion: "EXPORTA_REPORTE" } })).toBe(3);
    });
  });

  test("sin datos los indicadores quedan vacíos en lugar de dar 0 %", async () => {
    const vacio = await resumen("?periodo=2024-1");
    expect(vacio.body.ind01.valor).toBeNull();
    expect(vacio.body.ind02.valorDias).toBeNull();
    expect(vacio.body.ind04.valor).toBeNull();
  });
});
