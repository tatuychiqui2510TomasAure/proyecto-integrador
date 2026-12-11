# Guion para la feria: Plataforma para Gestión de Prácticas Profesionales

II Festival Universitario de Inteligencia Artificial · Muestra de Proyectos · 11 de diciembre de 2026

Este documento tiene dos partes:

1. **Cómo exponer el proyecto** frente al póster, con lo que se dice en cada parte.
2. **Cómo correr el programa** desde GitHub en un computador con Windows, para mostrarlo en vivo.

---

## Parte 1. Cómo exponer el proyecto

### Idea general

En la feria la gente pasa, se detiene uno o dos minutos y sigue. No se lee el póster: se cuenta una historia corta y se muestra el programa funcionando. El orden es:

1. Engancharlos con el problema (20 segundos).
2. Decir qué hicimos (20 segundos).
3. Mostrarlo funcionando (1 a 2 minutos).
4. Cerrar con los resultados (20 segundos).

Si alguien se queda más tiempo o es jurado, se usa la versión larga.

### Versión corta (1 minuto, para quien va pasando)

> "¿Alguna vez les tocó buscar práctica? Hoy en la universidad eso se maneja por correo, WhatsApp y carpetas compartidas. Son entre 250 y 400 estudiantes por semestre, más de 80 empresas y más de 2.000 documentos, y una postulación puede tardar de 5 a 15 días en tener respuesta.
>
> Nosotros hicimos una plataforma web donde el estudiante, la empresa y la coordinación hacen todo el proceso en un solo lugar: desde que el estudiante se postula hasta que recibe su nota y su paz y salvo digital. Y cada paso queda registrado: quién lo hizo y cuándo.
>
> [Mostrar la pantalla del estudiante con la barra de estados.] Aquí el estudiante ve en qué va su práctica.
>
> Lo probamos con 193 pruebas automáticas y con 100 usuarios al mismo tiempo, y el 95 % de las respuestas llegó en menos de un tercio de segundo."

### Versión completa (4 a 5 minutos, para el jurado o alguien interesado)

Recorran el póster de arriba hacia abajo, señalando cada bloque.

**1. Presentación (Título y autores)**

> "Buenas, somos María Fernanda, Juan Francisco y Óscar, de Ingeniería de Sistemas. Nuestro proyecto es una plataforma web para gestionar las prácticas profesionales de la Universidad de Pamplona."

**2. El problema (bloque 03)**

> "Hoy el proceso de prácticas es manual y está disperso: correos, mensajería, carpetas compartidas. La coordinación revisa a mano si el estudiante cumple créditos y promedio, controla los convenios en hojas de cálculo y consolida las notas a mano. Y nadie sabe con certeza en qué estado está cada postulación.
>
> Calculamos que por semestre son entre 250 y 400 estudiantes, más de 80 empresas con convenio y más de 2.000 documentos. Entonces nos preguntamos: ¿cómo mejorar la gestión, el seguimiento y la trazabilidad de las prácticas con una plataforma web que integre a estudiantes, empresas y coordinación?"

Si preguntan de dónde salen las cifras: *"Son estimaciones del proceso actual. Diseñamos una entrevista a coordinación y encuestas a estudiantes y empresas para confirmarlas."*

**3. La solución y los objetivos (bloques 01 y 02)**

> "La plataforma tiene tres roles. El **estudiante** busca ofertas, se postula, sube su plan de trabajo e informes y al final descarga su paz y salvo. La **empresa** publica ofertas, selecciona practicantes y los evalúa con una rúbrica. La **coordinación** valida empresas y convenios, verifica requisitos, hace el seguimiento y ve los indicadores del semestre."

**4. Cómo lo hicimos (bloque 04)**

> "Trabajamos con Scrum, en 6 sprints de dos semanas, con 18 historias de usuario. El frontend está en React con Vite y Tailwind, y el backend en Node.js con Express, Prisma y PostgreSQL, todo en TypeScript.
>
> Como esta es una feria de inteligencia artificial: usamos Claude Code como asistente en el análisis, la programación, las pruebas y la documentación. La IA nos ayudó a ir más rápido, pero las decisiones y la revisión de lo que hacía fueron nuestras."

**5. Demostración (bloque 05)**

Aquí se pasa al computador. Ver el recorrido en la sección "Recorrido para la demostración" de la Parte 2.

**6. Resultados (bloque 05)**

> "Entregamos las 18 historias. Una práctica recorre siete estados, de Postulado a Finalizada, y el sistema no deja saltarse pasos: por ejemplo, coordinación no puede autorizar el inicio si no hay plan de trabajo aprobado.
>
> En calidad: 165 pruebas automáticas de la API y 28 en el navegador, todas aprobadas. Simulamos 100 usuarios al mismo tiempo, sin errores, y el 95 % de las respuestas llegó en 275 milisegundos, cuando la meta era menos de 2 segundos. También revisamos la seguridad con el OWASP Top 10 y corregimos 6 hallazgos."

**7. Cierre (bloque 06)**

> "En resumen: la plataforma centraliza todo el proceso y deja registro de cada cambio. Lo que falta es probarla con usuarios reales y publicarla en un servidor de la universidad. ¿Tienen alguna pregunta?"

### Preguntas que pueden hacer

| Pregunta | Respuesta corta |
|---|---|
| ¿Ya la usa la universidad? | No todavía. Es un prototipo funcional; el siguiente paso es probarla con coordinación y publicarla en un servidor. |
| ¿Las cifras del problema son reales? | Son estimaciones. Diseñamos entrevista y encuestas para confirmarlas. |
| ¿Dónde está la IA? | En el proceso de desarrollo: usamos Claude Code para analizar, programar, probar y documentar. La plataforma en sí no usa IA; es un sistema de gestión. |
| ¿Qué pasa si un estudiante no cumple requisitos? | El sistema no lo deja postularse y le dice qué le falta (créditos o promedio). |
| ¿Qué pasa si dos personas cambian la misma postulación al tiempo? | La base de datos bloquea la fila mientras se hace el cambio, así no se pierden cupos. |
| ¿Cómo evitan que un estudiante vea datos de otro? | Cada ruta de la API revisa el rol y filtra por dueño. Hay 39 pruebas solo para eso. |
| ¿Cómo se sabe que el paz y salvo es real? | Tiene un código único que cualquiera puede verificar en una página pública. |
| ¿Qué tan rápida es? | Con 100 usuarios al tiempo, el 95 % de las respuestas tarda 275 ms. |
| ¿Por qué no está en internet? | Para publicarla falta configurar HTTPS, el correo institucional y copias de seguridad. Está documentado. |
| ¿Funciona en el celular? | Sí, la interfaz se adapta al tamaño de la pantalla. |

### Consejos

- No lean el póster: señalen el bloque y cuéntenlo con sus palabras.
- Tengan la plataforma abierta **antes** de que llegue el jurado, con la sesión iniciada.
- Si algo falla en la demo, sigan con calma y muestren las capturas del póster o de los manuales (`Actividad 5/Anexos`).
- Repártanse: uno habla, otro maneja el computador.

---

## Parte 2. Cómo correr el programa

### Lo que se necesita

- Un computador con **Windows** e internet (la primera vez descarga dependencias).
- **Node.js 20 o superior.** Descargar la versión LTS de https://nodejs.org e instalar con las opciones por defecto.
- **Git**, para descargar el proyecto: https://git-scm.com/download/win. Si no lo tienen, también sirve descargar el ZIP desde GitHub (botón verde **Code → Download ZIP**) y descomprimirlo.

No hace falta instalar PostgreSQL: el proyecto trae uno que se levanta solo.

Para comprobar que Node quedó instalado, abrir **Símbolo del sistema** (cmd) y escribir:

```
node -v
```

Debe salir algo como `v22.x.x` o mayor.

### Paso 1. Descargar el proyecto

En cmd:

```
cd %USERPROFILE%\Desktop
git clone https://github.com/tatuychiqui2510TomasAure/proyecto-integrador.git
cd proyecto-integrador\plataforma-practicas
```

### Paso 2. Crear el archivo de configuración (solo la primera vez)

Dentro de `plataforma-practicas\backend` hay un archivo `.env.example`. Hay que copiarlo como `.env` y ponerle una clave secreta. En cmd, desde `plataforma-practicas`:

```
cd backend
copy .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

El último comando imprime una clave larga. Abrir `backend\.env` con el Bloc de notas y reemplazar la línea

```
JWT_SECRET="cambie-este-secreto-por-uno-largo-y-aleatorio"
```

por la clave que salió, entre comillas, y guardar. (Si no se cambia, la plataforma igual funciona, pero muestra una advertencia.)

### Paso 3. Instalar y preparar la base de datos (solo la primera vez)

Esto tarda unos minutos. Se necesitan **dos ventanas de cmd**.

**Ventana 1**, deja la base de datos encendida (no cerrarla):

```
cd %USERPROFILE%\Desktop\proyecto-integrador\plataforma-practicas\backend
npm install
npm run db:local
```

Esperar a que diga `PostgreSQL local en postgresql://...`.

**Ventana 2**, crea las tablas y carga los datos de demostración:

```
cd %USERPROFILE%\Desktop\proyecto-integrador\plataforma-practicas\backend
npm run db:deploy
npm run db:seed
npm run db:demo
```

Cuando termine, **cerrar las dos ventanas**.

### Paso 4. Encender la plataforma (cada vez que se vaya a usar)

Dar **doble clic en `iniciar.bat`** (está en la carpeta `plataforma-practicas`).

Se abren tres ventanas negras (Base de datos, API y Página web) y, a los 20 segundos, el navegador en **http://localhost:5173**. **No cerrar las ventanas negras** mientras se presenta; para apagar todo, se cierran las tres.

La primera vez instala las dependencias del frontend, así que puede tardar un par de minutos más.

### Cuentas de demostración

Todas tienen la contraseña **`Practicas2026`**.

| Rol | Correo | Para qué sirve en la demo |
|---|---|---|
| Coordinación | coordinacion@unipamplona.edu.co | Indicadores, verificar requisitos, autorizar inicio |
| Empresa | empresa@solucionesandinas.co | Ofertas, preseleccionar, aceptar y evaluar |
| Estudiante | estudiante@unipamplona.edu.co | Ver ofertas y postularse |
| Estudiante (no cumple requisitos) | estudiante2@unipamplona.edu.co | Mostrar que el sistema no lo deja postularse |
| Julián Contreras | estudiante7@unipamplona.edu.co | Postulado: coordinación verifica requisitos |
| Mariana Peña | estudiante8@unipamplona.edu.co | En revisión: la empresa preselecciona |
| Camilo Rojas | estudiante4@unipamplona.edu.co | Aceptado: carga el plan de trabajo |
| Valentina Ortiz | estudiante3@unipamplona.edu.co | En ejecución: carga informes |
| Sofía Villamizar | estudiante5@unipamplona.edu.co | En evaluación |
| Daniel Suárez | estudiante6@unipamplona.edu.co | Finalizada con nota y paz y salvo |

### Recorrido para la demostración (2 minutos)

Consejo: abrir una ventana normal y otra en **modo incógnito** (Ctrl + Shift + N) para tener dos roles abiertos al tiempo.

1. **Estudiante** (`estudiante@...`): entrar a **Ofertas**, filtrar y abrir una. Mostrar el botón **Postularme**.
2. **Estudiante sin requisitos** (`estudiante2@...`): intentar postularse. El sistema dice qué le falta. *"Esto antes lo revisaba coordinación a mano."*
3. **Estudiante en ejecución** (`estudiante3@...`): ir a **Mis postulaciones** y mostrar la barra de 7 estados y el seguimiento con los informes.
4. **Estudiante finalizado** (`estudiante6@...`): mostrar la nota final y descargar el **paz y salvo** en PDF con su código de verificación.
5. **Coordinación** (`coordinacion@...`): abrir **Indicadores**, mostrar las 4 tarjetas con sus metas y descargar el reporte con el botón de exportación a Excel.
6. Si hay tiempo, en coordinación abrir **Postulaciones**, ver el historial de una práctica (quién hizo cada cambio y cuándo) e intentar autorizar el inicio de una práctica sin plan aprobado: el sistema no lo deja.

### Si algo sale mal

| Problema | Qué hacer |
|---|---|
| `'npm' no se reconoce como un comando` | Node no está instalado o no se reinició cmd. Instalar Node y abrir una ventana nueva. |
| La ventana **API** dice `Falta la variable de entorno JWT_SECRET` | Falta el archivo `backend\.env`. Repetir el Paso 2. |
| La página abre pero no deja entrar con las cuentas | No se cargaron los datos. Con `iniciar.bat` abierto, en otra ventana cmd dentro de `backend`, correr `npm run db:seed` y luego `npm run db:demo`. |
| La ventana **API** muestra error de conexión a la base de datos | La base tardó en encender. Cerrar la ventana API y volver a ejecutar `iniciar.bat`, o esperar y recargar. |
| `Port 5433 / 4000 / 5173 is already in use` | La plataforma ya estaba abierta. Cerrar todas las ventanas negras y volver a abrir `iniciar.bat`. |
| Windows pregunta por el **firewall** | Aceptar: es la base de datos local. |
| La página se ve en blanco | Esperar unos segundos y recargar con F5. |

### Plan B

Si el computador no arranca la plataforma, presentar con las capturas de los manuales de usuario (`Actividad 5/Anexos`: `estudiante.pdf`, `empresa.pdf`, `coordinacion.pdf`) y el panel de indicadores del póster.
