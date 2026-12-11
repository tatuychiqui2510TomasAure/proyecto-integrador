# Documentación técnica

Plataforma para Gestión de Prácticas Profesionales · Universidad de Pamplona · Proyecto Integrador 2026-2

Este documento es para quien vaya a instalar, mantener o ampliar la plataforma. Los manuales de uso por rol están en [`docs/manuales/`](manuales/).

## Contenido

1. [Arquitectura](#1-arquitectura)
2. [Tecnologías](#2-tecnologías)
3. [Estructura del repositorio](#3-estructura-del-repositorio)
4. [Instalación y ejecución](#4-instalación-y-ejecución)
5. [Configuración](#5-configuración)
6. [Modelo de datos](#6-modelo-de-datos)
7. [Flujo de la postulación](#7-flujo-de-la-postulación)
8. [API REST](#8-api-rest)
9. [Seguridad](#9-seguridad)
10. [Archivos, correo y tareas programadas](#10-archivos-correo-y-tareas-programadas)
11. [Pruebas](#11-pruebas)
12. [Cómo extender la plataforma](#12-cómo-extender-la-plataforma)
13. [Trazabilidad de requisitos](#13-trazabilidad-de-requisitos)

---

## 1. Arquitectura

Es una aplicación web de tres capas: el frontend (React) habla con una API REST (Express) que guarda los datos en PostgreSQL y los archivos en disco.

```mermaid
flowchart LR
  N["Navegador<br/>React + Vite"] -- "HTTPS / JSON<br/>Authorization: Bearer JWT" --> A["API REST<br/>Express + TypeScript"]
  A -- Prisma ORM --> B[("PostgreSQL")]
  A -- "PDF fuera de la BD (RNF-07)" --> D[["Carpeta uploads/"]]
  A -- Nodemailer --> C["Servidor SMTP<br/>(correo institucional)"]
  A -- "pdfkit / exceljs" --> R["Paz y salvo y reportes<br/>generados al vuelo"]
```

El backend se organiza por **módulos de negocio** (`src/modulos/<módulo>`). Cada módulo tiene:

- **Rutas** (`*.rutas.ts`): validan la entrada con zod, aplican autenticación y rol, y responden.
- **Servicio** (`*.servicio.ts`), cuando la lógica lo justifica: reglas de negocio reutilizables.

Lo que comparten todos los módulos está en `src/lib` (archivos, correo, avisos, bitácora, validación, errores) y `src/middlewares` (autenticación y manejo de errores). Esta separación en capas responde a RNF-05 (mantenibilidad).

**Decisiones importantes**

| Decisión | Motivo |
|---|---|
| Un solo punto cambia el estado de una postulación (`cambiarEstado`) | Las reglas RN-02 a RN-09 se aplican siempre, y el historial se escribe en la misma transacción con la fila bloqueada (`SELECT … FOR UPDATE`) |
| JWT de 30 minutos que se renueva en cada petición (`X-Token-Renovado`) | Sesión deslizante de RNF-01 sin guardar sesiones en el servidor. Las consultas automáticas (`X-Segundo-Plano: 1`) no la renuevan |
| El rol y el estado de la cuenta se leen de la base de datos en cada petición | Desactivar una cuenta tiene efecto inmediato y el rol del token no se puede falsificar |
| bcrypt en hilos de trabajo (`lib/contrasenas.ts`) | Con muchos ingresos a la vez, bcryptjs bloqueaba el hilo principal (la prueba de carga midió ingresos de 4 a 7 s) |
| PostgreSQL embebido (`embedded-postgres`) para desarrollo y pruebas | El equipo y el jurado no necesitan instalar PostgreSQL |
| Indicadores calculados en consulta, sin tablas de resumen | Siempre coinciden con los datos y aceptan cualquier filtro |

## 2. Tecnologías

| Capa | Tecnología | Versión |
|---|---|---|
| Lenguaje | TypeScript | 5.8 / 5.9 |
| Entorno | Node.js | 20 o superior (probado en 26) |
| Backend | Express | 4.22 |
| ORM | Prisma | 6.19 |
| Base de datos | PostgreSQL (embebido en desarrollo: `embedded-postgres` 17) | 17 |
| Validación | zod | 4 |
| Autenticación | jsonwebtoken (HS256), bcryptjs (costo 10) | 9 / 3 |
| Seguridad HTTP | helmet, cors, express-rate-limit | 8 / 2 / 8 |
| Archivos | multer (en memoria, 5 MB) | 2 |
| Documentos | pdfkit (paz y salvo, reporte PDF), exceljs (reporte Excel) | 0.17 / 4.4 |
| Correo | nodemailer | 10 |
| Frontend | React, React Router, Vite, Tailwind CSS | 19 / 7 / 6 / 4 |
| Pruebas | Jest + Supertest (API), Playwright (navegador) | 30 / 7 / 1.65 |

## 3. Estructura del repositorio

```
plataforma-practicas/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        modelo de datos
│   │   ├── migrations/          4 migraciones (actividades 2 a 4)
│   │   ├── seed.ts              datos mínimos (npm run db:seed)
│   │   └── demo.ts              datos de la sustentación (npm run db:demo)
│   ├── scripts/
│   │   ├── db-local.ts          PostgreSQL embebido en el puerto 5433
│   │   ├── servidor-e2e.ts      API aislada para pruebas e2e y de carga (4100 / 5435)
│   │   └── carga.ts             prueba de carga RNF-02
│   ├── src/
│   │   ├── app.ts               arma Express: helmet, CORS, JSON, rutas, errores
│   │   ├── server.ts            arranca el servidor y los avisos de convenios
│   │   ├── config.ts            variables de entorno
│   │   ├── lib/                 archivos, avisos, bitácora, contraseñas, correo, errores, prisma, validar
│   │   ├── middlewares/         autenticacion.ts (JWT + RBAC), errores.ts
│   │   └── modulos/             auth, usuarios, programas, estudiantes, empresas, convenios,
│   │                            ofertas, postulaciones, practicas, evaluaciones,
│   │                            notificaciones, reportes
│   └── tests/                   9 archivos Jest (165 pruebas)
├── frontend/
│   └── src/
│       ├── api.ts               cliente HTTP: token, renovación, descargas
│       ├── sesion.tsx           contexto de sesión
│       ├── App.tsx              rutas protegidas por rol
│       ├── componentes/         Layout, Campana, Postulacion, Documentos, Evaluacion, ui
│       └── paginas/             Publicas, Ofertas, estudiante/, empresa/, coordinador/
├── e2e/
│   ├── pruebas/                 28 pruebas Playwright de los tres roles
│   └── capturas/                genera las imágenes de los manuales
├── docs/                        manuales, documentación técnica, seguridad, resultados de carga
├── iniciar.bat                  abre base de datos, API y frontend
├── probar.bat                   pruebas del backend
├── probar-navegador.bat         pruebas de extremo a extremo
├── probar-carga.bat             prueba de carga
└── ver-base-de-datos.bat        Prisma Studio
```

## 4. Instalación y ejecución

**Requisitos:** Node.js 20 o superior y Microsoft Edge o Google Chrome para las pruebas en el navegador. No hace falta instalar PostgreSQL.

**En Windows, con los .bat** (funcionan con Node instalado directamente o con fnm):

1. `iniciar.bat`: la primera vez instala las dependencias. Abre tres ventanas (base de datos, API y página web), aplica las migraciones pendientes y abre `http://localhost:5173`.
2. Para cargar los datos de la sustentación, con la base de datos encendida: `cd backend` y `npm run db:demo`.

**Manualmente:**

```powershell
# Terminal 1: base de datos (puerto 5433)
cd backend
npm install
copy .env.example .env      # y cambie JWT_SECRET (sección 5)
npm run db:local

# Terminal 2: API (http://localhost:4000/api)
cd backend
npx prisma migrate deploy
npm run db:seed
npm run db:demo             # opcional: datos de la sustentación
npm run dev

# Terminal 3: frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

| Puerto | Servicio |
|---|---|
| 5173 | Frontend (Vite; reenvía `/api` a la API) |
| 4000 | API |
| 5433 | PostgreSQL de desarrollo |
| 5434 | PostgreSQL temporal de las pruebas Jest |
| 4100 / 5435 / 5180 | API, PostgreSQL y frontend aislados de las pruebas e2e y de carga |

**Compilar para producción:** `npm run build` en `backend` (genera `dist/`, se ejecuta con `npm start`) y en `frontend` (genera `dist/`, para servir con un servidor web que reenvíe `/api` a la API). Antes de publicar, revise la sección 6 de [`seguridad.md`](seguridad.md).

## 5. Configuración

Variables de `backend/.env` (el modelo está en `.env.example`):

| Variable | Valor por defecto | Uso |
|---|---|---|
| `DATABASE_URL` | `postgresql://practicas:practicas@localhost:5433/practicas` | Conexión a PostgreSQL |
| `JWT_SECRET` | — (obligatoria) | Firma de los tokens. Use al menos 32 caracteres aleatorios: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. La API avisa si es el de ejemplo y no arranca así en producción |
| `SESION_MINUTOS` | 30 | Minutos de inactividad antes de que venza la sesión (RNF-01) |
| `PORT` | 4000 | Puerto de la API |
| `FRONTEND_URL` | `http://localhost:5173` | Origen permitido por CORS y base de los enlaces de los correos |
| `UPLOADS_DIR` | `uploads` | Carpeta de los PDF |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | vacío / 587 | Servidor de correo. Si `SMTP_HOST` está vacío, los correos se escriben en la consola de la API |
| `CORREO_REMITENTE` | `practicas@unipamplona.edu.co` | Remitente de los correos |

Los parámetros académicos se cambian en el código y están marcados como supuestos hasta confirmar el reglamento:

| Parámetro | Dónde |
|---|---|
| Créditos y promedio mínimos de cada programa (RN-01) | Tabla `Programa` (API `POST/PATCH /api/programas`) |
| Criterios de las rúbricas, pesos 50/50 y nota aprobatoria 3,0 | `backend/src/modulos/evaluaciones/rubricas.ts` |
| Plazo de 15 días para la rúbrica de la empresa (Ind-04) | `backend/src/modulos/reportes/indicadores.ts` |
| Tamaño máximo de archivo, 5 MB (RNF-07) | `backend/src/config.ts` |

## 6. Modelo de datos

```mermaid
erDiagram
  Usuario ||--o| Estudiante : "es"
  Usuario ||--o| Coordinador : "es"
  Usuario ||--o| UsuarioEmpresa : "es"
  Empresa ||--|{ UsuarioEmpresa : "tiene"
  Programa ||--o{ Estudiante : "agrupa"
  Empresa ||--o{ Convenio : "firma"
  Empresa ||--o{ Oferta : "publica"
  Oferta }o--|{ Programa : "dirigida a"
  Estudiante ||--o{ Postulacion : "hace"
  Oferta ||--o{ Postulacion : "recibe"
  Postulacion ||--o{ HistorialEstado : "registra"
  Postulacion ||--o| Practica : "origina"
  Practica ||--o{ Documento : "tiene"
  Practica ||--o{ Evaluacion : "recibe (máx. 2)"
  Usuario ||--o{ Notificacion : "recibe"
  Usuario ||--o{ Bitacora : "genera"
  Usuario ||--o{ TokenRecuperacion : "solicita"
```

| Tabla | Contenido |
|---|---|
| `Usuario` | Cuenta: correo único, nombre, **rol** (ESTUDIANTE, EMPRESA, COORDINADOR), hash bcrypt, activo, aceptación de la política de datos |
| `Estudiante` | Código, programa, semestre, créditos, promedio, teléfono, ruta de la hoja de vida |
| `UsuarioEmpresa` / `Coordinador` | Perfil del usuario de empresa (empresa, cargo, tutor) y de coordinación |
| `Programa` | Programa académico con sus créditos y promedio mínimos |
| `Empresa` | NIT único, razón social, sector, estado del registro (PENDIENTE, APROBADA, RECHAZADA) y causa del rechazo |
| `Convenio` | Número único, fechas de inicio y fin, soporte PDF y fecha del aviso de vencimiento |
| `Oferta` | Título, descripción, perfil, modalidad, ciudad, cupos, fecha límite, estado (ABIERTA, CERRADA) y programas |
| `Postulacion` | Estudiante + oferta (únicos juntos), **estado**, causa de cierre, hoja de vida, soporte y fecha de entrevista |
| `HistorialEstado` | Cada cambio de estado: anterior, nuevo, usuario, causa y fecha (RN-09) |
| `Practica` | Nace al aceptar la postulación: fechas de inicio y fin, nota final, código y fecha del paz y salvo |
| `Documento` | Plan de trabajo, informes de avance e informe final: archivo, estado (EN_REVISION, APROBADO, DEVUELTO), observaciones, quién revisó y cuándo |
| `Evaluacion` | Rúbrica de la empresa o de coordinación: criterios (JSON), nota, fortalezas, aspectos por mejorar y evaluador. Una por tipo |
| `Notificacion` | Avisos de la campana: título, mensaje, enlace y fecha de lectura |
| `Bitacora` | Auditoría (RF-24): usuario, acción, entidad, identificador, detalle y fecha |
| `TokenRecuperacion` | Enlaces de recuperación y bienvenida: hash SHA-256, vencimiento y uso |

Los cambios al modelo se hacen en `schema.prisma` y se aplican con `npx prisma migrate dev --name <nombre>`. Esto crea una migración nueva en `prisma/migrations`, que `iniciar.bat` aplica sola (`prisma migrate deploy`).

## 7. Flujo de la postulación

La máquina de estados está en `backend/src/modulos/postulaciones/estados.ts`. Cualquier transición que no esté en la tabla se bloquea, y cada una indica qué rol puede hacerla. El frontend no decide qué botones mostrar: la API envía en cada postulación la lista `acciones` disponibles para el rol de quien consulta.

```mermaid
stateDiagram-v2
  [*] --> POSTULADO: estudiante se postula
  POSTULADO --> EN_REVISION: coordinación verifica requisitos (RN-01)
  EN_REVISION --> PRESELECCIONADO: empresa (fecha de entrevista)
  PRESELECCIONADO --> ACEPTADO: empresa (cupo, RN-02, RN-05)
  ACEPTADO --> EN_EJECUCION: coordinación (plan aprobado, RN-06)
  EN_EJECUCION --> EN_EVALUACION: coordinación (informe final aprobado)
  EN_EVALUACION --> FINALIZADA: coordinación (dos evaluaciones, RN-08)
  POSTULADO --> CERRADA: coordinación o estudiante
  EN_REVISION --> CERRADA: empresa, coordinación o estudiante
  PRESELECCIONADO --> CERRADA: empresa, coordinación o estudiante
  ACEPTADO --> CERRADA: coordinación
  EN_EJECUCION --> CERRADA: coordinación
  FINALIZADA --> [*]
  CERRADA --> [*]
```

Todo paso a CERRADA exige una causa (RN-07). Al finalizar se calcula la nota (`rubricas.ts`). Si es de 3,0 o más, se asigna un UUID como código del paz y salvo; el PDF se genera cada vez que se descarga (`paz-y-salvo.ts`).

**Documentos de seguimiento** (`practicas.rutas.ts`, función `motivoNoPermiteCarga`):

- El plan de trabajo solo se carga con la postulación ACEPTADO, y no si ya hay uno en revisión o aprobado.
- Los informes se cargan con la práctica EN_EJECUCION: un informe de avance a la vez y nada después del informe final.

## 8. API REST

Base: `/api`. Todas las rutas, salvo las marcadas como públicas, exigen `Authorization: Bearer <token>`. Las respuestas son JSON; los errores tienen la forma `{ "error": "mensaje", "detalles": [...] }`.

| Método y ruta | Rol | Descripción |
|---|---|---|
| `GET /salud` | Público | Comprobación de que la API responde |
| `POST /auth/login` | Público | Ingreso: devuelve el token y el perfil. Límite de 10 intentos por IP cada 15 min |
| `GET /auth/yo` | Todos | Perfil de la sesión |
| `POST /auth/logout` | Todos | Deja constancia en la bitácora |
| `POST /auth/recuperar` | Público | Envía el enlace de recuperación. Responde igual exista o no el correo |
| `POST /auth/restablecer` | Público | Cambia la contraseña con el enlace |
| `GET/POST /usuarios`, `GET/PATCH /usuarios/:id`, `PATCH /usuarios/:id/estado` | Coordinación | Administración de cuentas |
| `GET /programas` · `POST/PATCH /programas[/:id]` | Público · Coordinación | Programas activos y sus requisitos |
| `GET/PATCH /estudiantes/yo`, `PUT /estudiantes/yo/hoja-vida` | Estudiante | Perfil propio y hoja de vida |
| `GET /estudiantes/:id/hoja-vida` | Según relación | El mismo estudiante, coordinación o una empresa a la que se postuló |
| `POST /empresas` | Público | Solicitud de registro |
| `GET /empresas` · `GET /empresas/:id` | Coordinación · Coordinación o la propia empresa | Consulta |
| `PATCH /empresas/:id/estado` | Coordinación | Aprobar o rechazar con causa |
| `GET /convenios`, `GET /convenios/:id/soporte` | Coordinación, empresa (solo los suyos) | Convenios con su vigencia |
| `POST /convenios`, `PATCH /convenios/:id` | Coordinación | Registrar y renovar (multipart con `soporte`) |
| `GET /ofertas`, `GET /ofertas/:id` | Todos | El estudiante ve solo las abiertas; la empresa, solo las suyas |
| `POST /ofertas`, `PATCH /ofertas/:id` | Empresa | Publicar y editar (RN-03) |
| `PATCH /ofertas/:id/cerrar` | Empresa, coordinación | Cerrar |
| `POST /ofertas/:id/postulaciones` | Estudiante | Postularse (multipart: `hojaVida`, `soporte`, opcionales) |
| `GET /ofertas/:id/postulaciones` | Empresa dueña, coordinación | Postulantes de una oferta |
| `GET /postulaciones[?estado&ofertaId]`, `GET /postulaciones/:id` | Todos (filtrado por dueño) | Lista y detalle con historial y `acciones` |
| `PATCH /postulaciones/:id/estado` | Según la transición | `{ estado, causa?, fechaEntrevista? }` |
| `GET /postulaciones/estados` | Todos | Tabla de estados y transiciones |
| `GET /postulaciones/:id/hoja-vida` · `/soporte` | Según relación | Archivos de la postulación |
| `GET /practicas/:id` | Según relación | Práctica con sus documentos |
| `POST /practicas/:id/documentos` | Estudiante | Cargar plan o informe (multipart: `tipo`, `archivo`) |
| `PATCH /documentos/:id` | Coordinación | Aprobar o devolver con observaciones |
| `GET /documentos/:id/archivo` | Según relación | Descargar el documento |
| `GET /evaluaciones/rubricas` | Todos | Criterios, pesos y nota aprobatoria |
| `GET/POST /practicas/:id/evaluaciones` | Según relación · Empresa, coordinación | Consultar y registrar la rúbrica |
| `GET /practicas/:id/paz-y-salvo` | Según relación | PDF del paz y salvo |
| `GET /paz-y-salvo/verificar/:codigo` | Público | Verificación sin datos sensibles |
| `GET /notificaciones`, `PATCH /notificaciones/:id/leida`, `POST /notificaciones/leer-todas` | Todos (solo los propios) | Avisos de la campana |
| `GET /reportes/filtros`, `GET /reportes/resumen`, `GET /reportes/exportar?formato=xlsx\|pdf` | Coordinación | Indicadores y exportación |

"Según relación" significa que el estudiante solo accede a lo suyo, la empresa a lo de sus ofertas y coordinación a todo (`verificarAcceso` en `postulaciones.servicio.ts`).

## 9. Seguridad

El análisis completo, con hallazgos y pruebas, está en [`seguridad.md`](seguridad.md). En resumen:

- **Autenticación:** contraseñas con bcrypt de costo 10. JWT HS256 de 30 minutos con renovación deslizante. Límite de intentos por IP. Mensajes y tiempos de error iguales exista o no la cuenta.
- **Autorización:** `autenticar` + `autorizar(...roles)` en cada router, más la comprobación de pertenencia de cada recurso.
- **Entrada:** zod en todas las rutas, cuerpos JSON de máximo 100 KB, y consultas parametrizadas con Prisma.
- **Archivos:** solo PDF (por tipo MIME y por la firma `%PDF-`) de hasta 5 MB, guardados con un nombre UUID fuera de la carpeta pública.
- **HTTP:** helmet (CSP, HSTS, nosniff y frame options) y CORS limitado al frontend.
- **Auditoría:** `registrarBitacora` en 43 puntos del código.

## 10. Archivos, correo y tareas programadas

- **Archivos** (`lib/archivos.ts`): se reciben en memoria (multer), se valida la firma y se escriben en `UPLOADS_DIR/<hojas-vida|convenios|documentos|postulaciones>/<uuid>.pdf`. La base de datos guarda solo la ruta relativa. Las copias de seguridad deben incluir esta carpeta.
- **Avisos** (`lib/avisos.ts`): `avisar()` crea la notificación de la campana para cada destinatario activo y envía el correo. Los enlaces dependen del rol de quien recibe.
- **Correo** (`lib/correo.ts`): nodemailer con SMTP. Sin SMTP configurado, el correo se imprime en la consola. En las pruebas se guarda en una bandeja en memoria.
- **Tarea diaria:** `server.ts` revisa una vez al día los convenios que vencen en 30 días o menos y avisa a coordinación y a la empresa (`programarAvisosConvenios`).
- **Cierre de ofertas:** las ofertas vencidas se cierran al consultarlas (`cerrarOfertasVencidas`), así que no hace falta una tarea aparte.

## 11. Pruebas

| Tipo | Herramienta | Cantidad | Cómo se ejecuta | Base de datos |
|---|---|---:|---|---|
| API (unitarias y de integración) | Jest + Supertest | 165 | `probar.bat` o `npm test` en `backend` (unos 30 s) | PostgreSQL temporal en el puerto 5434 |
| Seguridad | Jest + Supertest | 17 (incluidas en las 165) | `npx jest tests/act5-seguridad.test.ts` | La misma |
| Extremo a extremo | Playwright en Edge | 28 | `probar-navegador.bat` (unos 2 min) | API aislada en 4100 / 5435 |
| Carga (RNF-02) | Script propio | 100 usuarios, 70 s | `probar-carga.bat` | La misma API aislada |

Ninguna prueba toca los datos de demostración. Los resultados de la prueba de carga están en [`resultados/`](resultados/): p95 de 275 ms con uso normal y de 1.257 ms sin pausas entre acciones, sin errores.

Las capturas de los manuales se regeneran con `npx playwright test -c playwright.capturas.config.ts` en `e2e`.

## 12. Cómo extender la plataforma

**Agregar un programa académico (RNF-05):** no requiere cambiar código. Se crea con `POST /api/programas` (`nombre`, `creditosMinimos`, `promedioMinimo`) o en la tabla `Programa` con `ver-base-de-datos.bat`. Aparece de inmediato en los filtros, los formularios y los indicadores.

**Agregar un módulo nuevo:**

1. Cree `src/modulos/<nombre>/<nombre>.rutas.ts` con un `Router`, `autenticar` y `autorizar(...)`.
2. Valide la entrada con `validar(esquemaZod, req.body)` y envuelva cada manejador con `ruta(...)`, para que los errores lleguen al manejador central.
3. Registre las acciones importantes con `registrarBitacora` y, si alguien debe enterarse, con `avisar`.
4. Monte el router en `src/app.ts` y agregue sus pruebas en `tests/`.

**Cambiar el flujo de la postulación:** edite la tabla `TRANSICIONES` en `estados.ts`, agregue la regla en `cambiarEstado` si la transición tiene condiciones, y el texto del botón en `TEXTO_ACCION` (`frontend/src/componentes/Postulacion.tsx`).


## 13. Trazabilidad de requisitos

| Requisito | Dónde se cumple | Cómo se comprueba |
|---|---|---|
| RF-01 a RF-03, HU-01 a HU-03 | `modulos/auth`, `modulos/usuarios` | `act2-autenticacion`, `01-acceso` y `05-usuarios` (e2e) |
| RF-04, HU-04 | `modulos/estudiantes` | `act2-empresas-convenios` |
| RF-05 a RF-08, HU-05 a HU-07 | `modulos/empresas`, `modulos/convenios` | `act2-empresas-convenios`, `02-empresa` (e2e) |
| RF-09 a RF-14, HU-08 a HU-13 | `modulos/ofertas`, `modulos/postulaciones` | `act3-ofertas-postulaciones`, `03-practica` (e2e) |
| RF-15 a RF-18, HU-14 y HU-15 | `modulos/practicas`, `modulos/notificaciones` | `act4-seguimiento`, `act4-avisos` |
| RF-19 a RF-21, HU-16 | `modulos/evaluaciones` | `act4-evaluacion`, `03-practica` (e2e) |
| RF-22 y RF-23, HU-17 y HU-18 | `modulos/reportes` | `act4-indicadores`, `04-indicadores` (e2e) |
| RF-24 | `lib/bitacora.ts` | Pruebas de bitácora en cada módulo |
| RNF-01 Seguridad | `middlewares/autenticacion.ts`, `lib/contrasenas.ts` | `act2-autenticacion`, `act5-seguridad` |
| RNF-02 Rendimiento | Índices de Prisma, bcrypt en hilos | `probar-carga.bat`, `docs/resultados/` |
| RNF-03 Usabilidad | Diseño adaptable con Tailwind; menú móvil | Pruebas e2e en Edge |
| RNF-05 Mantenibilidad | Capas y módulos; programas configurables | Sección 12 |
| RNF-06 Privacidad | Aceptación de la Ley 1581 en el registro | `act2-empresas-convenios` |
| RNF-07 Documentos | `lib/archivos.ts` | `act2-empresas-convenios`, `act5-seguridad` |
