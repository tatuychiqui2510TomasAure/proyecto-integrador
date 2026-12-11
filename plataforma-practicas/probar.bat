@echo off
rem Ejecuta todas las pruebas automaticas del backend (Jest + Supertest).
rem Usan su propia base de datos temporal, asi que no tocan los datos de demostracion.
cd /d "%~dp0backend"

set "NPM=npm"
where npm >nul 2>nul
if errorlevel 1 set "NPM=fnm exec --using=default -- npm.cmd"

call %NPM% test
echo.
echo Si al final dice "Tests: ... passed" sin "failed", todo esta funcionando.
pause
