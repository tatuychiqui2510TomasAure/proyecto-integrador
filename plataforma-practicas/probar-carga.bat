@echo off
rem Prueba de carga de RNF-02: 100 usuarios simultaneos; el 95 % de las peticiones debe
rem responder en menos de 2 segundos. Usa su propia base de datos temporal, asi que no toca
rem los datos de demostracion. Tarda cerca de 2 minutos. Cierre iniciar.bat si esta abierto
rem para que no compitan por el procesador.
rem Sin pausas entre acciones (prueba de estres):  set PAUSA_MS=0  antes de ejecutarlo.
cd /d "%~dp0backend"

set "NPM=npm"
where npm >nul 2>nul
if errorlevel 1 set "NPM=fnm exec --using=default -- npm.cmd"

call %NPM% run carga
echo.
echo El informe queda en docs\resultados\ con la fecha y hora de la prueba.
pause
