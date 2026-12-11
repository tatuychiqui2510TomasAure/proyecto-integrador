@echo off
rem Abre la base de datos, la API y la pagina web, cada una en su ventana.
rem Para apagar el sistema, cierre las tres ventanas.
cd /d "%~dp0"

rem Node puede estar instalado directamente o con fnm (que solo se activa en PowerShell).
set "NPM=npm"
where npm >nul 2>nul
if errorlevel 1 set "NPM=fnm exec --using=default -- npm.cmd"
call %NPM% -v >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instale Node 20 o superior, o fnm con una version por defecto.
  pause
  exit /b 1
)

if not exist "backend\node_modules" (
  echo Instalando dependencias del backend, solo la primera vez...
  pushd backend & call %NPM% install & popd
)
if not exist "frontend\node_modules" (
  echo Instalando dependencias del frontend, solo la primera vez...
  pushd frontend & call %NPM% install & popd
)

start "Base de datos" cmd /k "cd backend && %NPM% run db:local"
timeout /t 10 /nobreak >nul
rem Aplica las migraciones pendientes antes de arrancar la API.
start "API" cmd /k "cd backend && %NPM% run db:deploy && %NPM% run dev"
start "Pagina web" cmd /k "cd frontend && %NPM% run dev"
timeout /t 10 /nobreak >nul
start http://localhost:5173
