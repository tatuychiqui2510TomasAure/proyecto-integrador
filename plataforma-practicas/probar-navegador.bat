@echo off
rem Pruebas de extremo a extremo: abre la plataforma en Microsoft Edge y recorre el flujo de
rem estudiante, empresa y coordinacion (Playwright). Usan su propia base de datos temporal,
rem asi que no tocan los datos de demostracion. No hace falta tener iniciar.bat abierto.
rem Para ver el navegador mientras trabaja:  probar-navegador.bat --headed
cd /d "%~dp0e2e"

set "NPM=npm"
set "NPX=npx"
where npm >nul 2>nul
if errorlevel 1 (
  set "NPM=fnm exec --using=default -- npm.cmd"
  set "NPX=fnm exec --using=default -- npx.cmd"
)

if not exist "node_modules" (
  echo Instalando Playwright, solo la primera vez...
  call %NPM% install
)

call %NPX% playwright test %*
echo.
echo Si al final dice "passed" sin "failed", todo el recorrido funciona en el navegador.
echo El informe detallado queda en e2e\playwright-report\index.html
pause
