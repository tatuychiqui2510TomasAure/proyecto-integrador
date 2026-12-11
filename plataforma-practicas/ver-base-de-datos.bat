@echo off
rem Abre Prisma Studio para ver las tablas de la base de datos y sus relaciones.
rem La plataforma debe estar encendida (iniciar.bat), porque usa la misma base de datos.
cd /d "%~dp0backend"

set "NPM=npx"
where npx >nul 2>nul
if errorlevel 1 set "NPM=fnm exec --using=default -- npx.cmd"

echo Abriendo Prisma Studio en http://localhost:5555 ...
echo Para cerrarlo, cierre esta ventana.
start "" cmd /c "timeout /t 6 /nobreak >nul & start http://localhost:5555"
call %NPM% prisma studio --port 5555 --browser none
pause