# Plataforma para Gestión de Prácticas Profesionales

Proyecto Integrador · Universidad de Pamplona · 2026-2

Monorepo con el backend (Node.js, Express, Prisma, PostgreSQL) y el frontend (React, Vite, Tailwind CSS), ambos en TypeScript.

| Actividad | Alcance | Historias |
|---|---|---|
| 2 | Autenticación, roles, registro de empresas y convenios | HU-01 a HU-07 |
| 3 | Ofertas, motor de postulaciones y gestión de estados | HU-08 a HU-13 |
| 4 | Informes de seguimiento, avisos, evaluación, paz y salvo, indicadores y reportes | HU-14 a HU-18 |

## Requisitos

Node.js 20 o superior. No hace falta instalar PostgreSQL: `npm run db:local` levanta uno embebido.

## Puesta en marcha

```bash
# Terminal 1: base de datos local (puerto 5433)
cd backend
npm install
cp .env.example .env
npm run db:local

# Terminal 2: API (http://localhost:4000/api)
cd backend
npx prisma migrate deploy
npm run db:seed
npm run dev

# Terminal 3: frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Cuentas de demostración (contraseña `Practicas2026`):

| Rol | Correo |
|---|---|
| Coordinador | coordinacion@unipamplona.edu.co |
| Estudiante | estudiante@unipamplona.edu.co |
| Estudiante sin requisitos | estudiante2@unipamplona.edu.co |
| Empresa aprobada | empresa@solucionesandinas.co |
| Empresa pendiente | empresa2@agronorte.co |

Para la sustentación, `npm run db:demo` (en `backend`) agrega estudiantes en cada etapa del flujo, dos empresas más y documentos PDF de ejemplo. No borra nada y se puede correr varias veces.

| Estudiante | Correo | Etapa |
|---|---|---|
| Valentina Ortiz | estudiante3@unipamplona.edu.co | En ejecución: carga informes de avance y final |
| Camilo Rojas | estudiante4@unipamplona.edu.co | Aceptado: carga el plan de trabajo |
| Sofía Villamizar | estudiante5@unipamplona.edu.co | En evaluación: falta la evaluación de coordinación |
| Daniel Suárez | estudiante6@unipamplona.edu.co | Finalizada con paz y salvo |
| Julián Contreras | estudiante7@unipamplona.edu.co | Postulado: coordinación verifica requisitos |
| Mariana Peña | estudiante8@unipamplona.edu.co | En revisión: la empresa preselecciona |
| Andrea Castro | estudiante9@unipamplona.edu.co | Rechazada por la empresa |

Empresas nuevas: empresa3@energiadeloriente.co y empresa4@constructoralosandes.co.

Sin SMTP configurado, los correos (recuperación de contraseña, avisos) se muestran en la consola del backend.

## Pruebas

```bash
cd backend
npm test
```

Levantan un PostgreSQL embebido vacío, aplican las migraciones y prueban la API por HTTP (Jest + Supertest).

### Pruebas de extremo a extremo en el navegador (Actividad 5)

`probar-navegador.bat` (o `cd e2e && npm install && npx playwright test`) abre la plataforma en Microsoft Edge con Playwright y recorre lo que hace cada rol. Playwright arranca solo una API aislada (`npm run e2e:servidor` en `backend`, puerto 4100, con un PostgreSQL embebido propio en el 5435 que se crea vacío y se carga con la semilla) y el frontend en el puerto 5180, así que no hace falta tener `iniciar.bat` abierto y los datos de demostración no se tocan.

| Archivo | Qué recorre |
|---|---|
| `e2e/pruebas/01-acceso.spec.ts` | Ingreso, error de contraseña, menú por rol, cierre de sesión y bloqueo de rutas de otro rol (HU-01, HU-03) |
| `e2e/pruebas/02-empresa.spec.ts` | Registro de empresa, aprobación, convenio con PDF, publicación de oferta y búsqueda del estudiante (HU-05 a HU-09) |
| `e2e/pruebas/03-practica.spec.ts` | Práctica completa: postulación, requisitos, preselección con entrevista, aceptación, plan de trabajo, inicio, informe final, rúbricas, nota ponderada, paz y salvo y su verificación pública, historial (HU-10 a HU-16) |
| `e2e/pruebas/04-indicadores.spec.ts` | Panel de indicadores y exportación a Excel y PDF; los otros roles no lo ven (HU-17, HU-18) |
| `e2e/pruebas/05-usuarios.spec.ts` | Coordinación corrige créditos y promedio de un estudiante y desactiva una cuenta (HU-03) |

Para ver el navegador mientras trabaja: `probar-navegador.bat --headed`. Con Chrome en lugar de Edge: `set NAVEGADOR=chrome` antes de ejecutarlo. Si algo falla, el informe con capturas y la traza queda en `e2e/playwright-report/index.html`.

### Prueba de carga de RNF-02 (Actividad 5)

`probar-carga.bat` (o `npm run carga` en `backend`) comprueba RNF-02: el 95 % de las peticiones debe responder en menos de 2 segundos con 100 usuarios simultáneos. Arranca la misma API aislada de las pruebas en el navegador, crea 100 cuentas (80 estudiantes, 12 de empresa y 8 de coordinación), 25 ofertas y 160 postulaciones, y simula durante 70 segundos lo que hace cada rol: ingresar, postularse, consultar ofertas, postulaciones, avisos, convenios e indicadores. El informe queda en `docs/resultados/`.

| Escenario | Peticiones | p95 | Menos de 2 s | Errores |
|---|---:|---:|---:|---:|
| Uso normal (pausa de 0,5 a 1,5 s entre acciones) | 6.270 | 275 ms | 100 % | 0 |
| Estrés, sin pausas (`set PAUSA_MS=0`) | 5.236 | 1.257 ms | 99,1 % | 0 |

La primera corrida mostró que el ingreso tardaba de 4 a 7 s cuando muchos usuarios entraban a la vez: bcryptjs ocupaba el hilo principal de Node. Ahora las contraseñas se comparan en hilos de trabajo (`backend/src/lib/contrasenas.ts`) y el ingreso bajó a 304 ms de mediana.

### Revisión de seguridad (Actividad 5)

El informe está en [`docs/seguridad.md`](docs/seguridad.md): controles frente al OWASP Top 10, hallazgos con su estado y análisis de `npm audit`. Las pruebas de ataque (acceso a datos ajenos, tokens alterados, archivos falsos, inyección, cabeceras) están en `backend/tests/act5-seguridad.test.ts` y corren con el resto en `probar.bat`.

Si copia `.env.example` como `.env`, cambie `JWT_SECRET` por uno aleatorio; la API avisa al arrancar si sigue el de ejemplo:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Documentación (Actividad 5)

| Documento | Contenido |
|---|---|
| [Manual del estudiante](docs/manuales/estudiante.md) | Perfil, ofertas, postulación, seguimiento, evaluación y paz y salvo |
| [Manual de la empresa](docs/manuales/empresa.md) | Registro, ofertas, selección de practicantes y rúbrica |
| [Manual de coordinación](docs/manuales/coordinacion.md) | Usuarios, empresas, convenios, postulaciones, evaluación e indicadores |
| [Documentación técnica](docs/tecnica.md) | Arquitectura, instalación, configuración, modelo de datos, flujo, API, pruebas y cómo extender |
| [Revisión de seguridad](docs/seguridad.md) | OWASP Top 10, hallazgos y dependencias |
| [Resultados de carga](docs/resultados/) | Informes de la prueba de RNF-02 |
