# Revisión de seguridad

Plataforma para Gestión de Prácticas Profesionales · Actividad 5 · 25 de noviembre de 2026

## 1. Alcance y método

Se revisó el código del backend (Express, Prisma, PostgreSQL) y del frontend (React) frente a las diez categorías del OWASP Top 10 (2021) y a los requisitos RNF-01 (seguridad), RNF-06 (privacidad) y RNF-07 (documentos). La revisión tuvo cuatro partes:

1. **Lectura del código** de cada ruta de la API: quién puede llamarla, qué valida y qué devuelve.
2. **Pruebas automáticas de ataque** en `backend/tests/act5-seguridad.test.ts` (17 pruebas), que se suman a las de control de acceso de las actividades 2 a 4.
3. **Auditoría de dependencias** con `npm audit`.
4. **Revisión de la configuración** (`.env`, cabeceras, CORS, límites).

Resultado de las pruebas después de los ajustes: **165 pruebas del backend y 25 de extremo a extremo pasan**.

## 2. Resumen

No se encontraron vulnerabilidades críticas. El control de acceso se aplica en el servidor en cada ruta, las consultas a la base de datos están parametrizadas y los archivos se validan por su contenido. Se corrigieron seis puntos, de los cuales el más importante era de configuración: el archivo `.env` del equipo usaba el secreto JWT publicado en `.env.example`. Con ese secreto, cualquiera que lea el repositorio podría firmar tokens válidos. Quedan cuatro riesgos aceptados, propios de una instalación local para la sustentación, que se deben atender antes de un despliegue real (sección 6).

| Severidad | Encontrados | Corregidos | Aceptados |
|---|---:|---:|---:|
| Alta | 1 | 1 | 0 |
| Media | 2 | 2 | 0 |
| Baja | 7 | 3 | 4 |

## 3. Controles verificados por categoría

| OWASP 2021 | Control en la plataforma | Evidencia |
|---|---|---|
| **A01** Control de acceso | Cada ruta exige sesión (`autenticar`) y rol (`autorizar`). Además, cada recurso comprueba que pertenece al usuario: el estudiante solo ve lo suyo y la empresa solo lo de sus ofertas (`verificarAcceso`). Las listas se filtran en el servidor, aunque el cliente pida otro `empresaId`. El frontend oculta menús, pero la decisión la toma siempre el backend. | `act5-seguridad`: barrido de 7 recursos de una práctica ajena (403 para otro estudiante y otra empresa), filtros manipulados, rutas de coordinación. `act2-roles`, `act3`, `act4` |
| **A02** Fallas criptográficas | Las contraseñas se guardan con bcrypt de costo 10 y nunca salen en las respuestas. Los enlaces de recuperación son aleatorios (256 bits), se guardan como SHA-256, vencen en 1 hora y sirven una sola vez. Los JWT se firman con HS256. | `act2-autenticacion`, `act5-seguridad` (respuesta de ingreso sin hash) |
| **A03** Inyección | Prisma parametriza todas las consultas. La única consulta SQL escrita a mano (`SELECT … FOR UPDATE`) usa una plantilla con parámetros. Toda entrada pasa por esquemas zod. React escapa el texto y no se usa `dangerouslySetInnerHTML`. | `act5-seguridad`: búsqueda con `' OR 1=1; DROP TABLE` |
| **A04** Diseño inseguro | La máquina de estados de la postulación bloquea cualquier transición no prevista y exige el rol correcto. Las reglas de negocio (RN-01 a RN-09) se validan en el servidor, y la fila de la postulación se bloquea dentro de la transacción para evitar dobles cambios simultáneos. | `act3-ofertas-postulaciones` |
| **A05** Configuración | Helmet agrega las cabeceras de seguridad (CSP, HSTS, `nosniff`, `X-Frame-Options`) y oculta `X-Powered-By`. CORS solo admite el frontend configurado. Los cuerpos JSON tienen un límite de 100 KB y los errores salen sin detalles internos. | `act5-seguridad`: cabeceras, CORS, JSON mal formado, cuerpo de 150 KB |
| **A06** Componentes vulnerables | `npm audit` sin vulnerabilidades explotables en tiempo de ejecución (sección 5). | Sección 5 |
| **A07** Autenticación | El mensaje de error no dice si falló el correo o la contraseña, y el tiempo de respuesta es igual exista o no la cuenta (hash ficticio). El ingreso permite 10 intentos por IP cada 15 minutos. La sesión expira tras 30 minutos sin actividad (RNF-01) y el rol se lee de la base de datos en cada petición, no del token. Una cuenta desactivada pierde el acceso de inmediato. La contraseña exige al menos 8 caracteres con letras y números. | `act2-autenticacion`, `act5-seguridad`: `alg: none`, token con el rol alterado, rol falso firmado |
| **A08** Integridad de datos y archivos | Solo se aceptan PDF (por tipo MIME y por la firma `%PDF-` del contenido) de hasta 5 MB (RNF-07). Se guardan con un nombre aleatorio (UUID), fuera de la base de datos y fuera de la carpeta pública, y solo se descargan por la API con permiso. | `act5-seguridad`: ejecutable renombrado a `.pdf`, nombre `../../../server.ts.pdf`. `act2-empresas-convenios` |
| **A09** Registro y monitoreo | La bitácora (RF-24) registra 43 acciones con usuario y fecha: ingresos exitosos y fallidos, cambios de estado, revisiones, evaluaciones y exportaciones. | `act2-autenticacion` (cada intento queda en la bitácora), `act4` |
| **A10** SSRF | No aplica: el servidor no hace peticiones a direcciones que dé el usuario. | — |

## 4. Hallazgos

| # | Severidad | Hallazgo | Estado |
|---|---|---|---|
| S-01 | Alta | El `.env` del equipo usaba el `JWT_SECRET` de `.env.example`, que está en el repositorio. Con él se pueden fabricar tokens de cualquier usuario. | **Corregido.** Se generó un secreto aleatorio de 64 caracteres en `.env`, que no se sube al repositorio. `config.ts` avisa al arrancar si el secreto es el de ejemplo o tiene menos de 32 caracteres, y en producción no deja arrancar. |
| S-02 | Media | La verificación del JWT no fijaba el algoritmo. La librería ya rechazaba `alg: none`, pero dependía de su configuración por defecto. | **Corregido.** Se firma y se verifica solo con HS256. Prueba: token `alg: none` rechazado. |
| S-03 | Media | Un usuario de rol empresa sin empresa vinculada habría visto las postulaciones, ofertas y convenios de todas las empresas, porque el filtro `empresaId` quedaba vacío. Ningún flujo actual crea una cuenta así, pero bastaría un error de datos. | **Corregido.** `autenticar` rechaza esas cuentas con 403. |
| S-04 | Baja | Un cuerpo JSON de más de 100 KB respondía 500 (error interno) en lugar de 413. | **Corregido.** Ahora responde 413. |
| S-05 | Baja | El nombre de descarga de algunos PDF se arma con datos escritos por usuarios (número del convenio, código del estudiante). Con comillas o tildes, la cabecera `Content-Disposition` se rompía y la descarga fallaba. | **Corregido.** `nombreSeguro()` deja solo letras, números, punto y guion. |
| S-06 | Baja | La recuperación de contraseña compartía el contador de intentos con el ingreso, y el restablecimiento no tenía límite. | **Corregido.** La recuperación y el restablecimiento tienen su propio límite (5 por IP cada 15 minutos). La comprobación de la ruta del archivo también quedó estricta (`raiz + separador`). |
| S-07 | Baja | El token de sesión se guarda en `localStorage`. Si hubiera una falla XSS, un script podría leerlo. | **Aceptado.** No hay inyección de HTML en el frontend, React escapa el texto y el token vence a los 30 minutos sin actividad. Para producción conviene una cookie `HttpOnly` con `SameSite=Strict`. |
| S-08 | Baja | Las respuestas de postulaciones incluyen la ruta interna de los archivos (por ejemplo `hojas-vida/<uuid>.pdf`). | **Aceptado.** La ruta es aleatoria y solo sirve a través de la API con permiso. No revela datos personales. |
| S-09 | Baja | La solicitud de recuperación tarda un poco más cuando el correo existe, porque envía el correo. Por tiempo de respuesta se podría intuir qué correos están registrados. | **Aceptado.** El mensaje es el mismo en ambos casos y el límite de 5 solicitudes por IP frena el sondeo. En producción, el envío iría a una cola. |
| S-10 | Baja | Cualquier usuario de la empresa puede registrar la rúbrica, no solo quien está marcado como tutor (`esTutor`). | **Aceptado como regla de negocio.** Se registra quién evaluó y la evaluación no se puede cambiar. Si coordinación lo pide, se restringe a `esTutor`. |

## 5. Dependencias (`npm audit`, 25 de noviembre de 2026)

| Paquete | Severidad | Dónde se usa | Análisis |
|---|---|---|---|
| `prisma` → `@prisma/config`, `effect`, `deepmerge-ts` | Alta | Herramienta de línea de comandos para las migraciones | No se ejecuta al atender peticiones y no recibe datos de usuarios. La corrección exige pasar a Prisma 7, un cambio mayor que no conviene antes de la sustentación. |
| `exceljs` → `uuid` < 11.1.1 | Moderada | Exportación a Excel | La falla solo afecta a `uuid` v3, v5 y v6 cuando se le pasa un búfer. exceljs no usa esas funciones. |
| `eslint`, `typescript-eslint` (frontend) | Moderada | Revisión de estilo del código | Son herramientas de desarrollo y no forman parte de la aplicación. |

Conclusión: ninguna vulnerabilidad se puede explotar desde la plataforma. Se recomienda actualizar Prisma a la versión 7 después de la sustentación.

## 6. Antes de un despliegue real

La sustentación se hace en un computador local, sin exposición a internet. Para publicar la plataforma se necesitaría además:

1. **HTTPS** con un proxy (Nginx o Caddy) y `NODE_ENV=production`, para que el arranque exija un secreto JWT fuerte.
2. **Servir el frontend compilado** (`npm run build`) con su propia política CSP. Hoy la CSP de Helmet solo protege las respuestas de la API.
3. **Sesión en cookie `HttpOnly`** en lugar de `localStorage` (S-07).
4. **Límite de intentos guardado en la base de datos o en Redis** si hay varias instancias, y `app.set("trust proxy", 1)` detrás del proxy, para que el límite cuente la IP real.
5. **Copias de seguridad diarias** de PostgreSQL y de la carpeta `uploads` (RNF-04).
6. **SMTP institucional** con SPF y DKIM para los avisos por correo.

## 7. Cómo repetir la revisión

```powershell
cd backend
npx jest tests/act5-seguridad.test.ts   # solo las pruebas de seguridad
npm test                                # todas (165)
npm audit --omit=dev                    # dependencias que usa la aplicación
```
