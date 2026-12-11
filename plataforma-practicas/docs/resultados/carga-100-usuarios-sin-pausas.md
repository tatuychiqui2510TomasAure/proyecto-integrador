# Prueba de carga RNF-02

- Fecha: 25/11/2026, 9:48:28 p. m.
- Usuarios simultáneos: 100 (80 estudiantes, 12 de empresa, 8 de coordinación)
- Duración: 10 s de ingreso escalonado y 30 s de uso; pausa media entre acciones de 0 ms
- Equipo: DESKTOP-4NF0MTM, Node v26.13.1, API y base de datos en el mismo equipo

## Resultado

**CUMPLE** RNF-02: el percentil 95 es 1257 ms (límite 2000 ms).

- Peticiones: 5236 (129.6 por segundo)
- Respondidas en menos de 2 s: 99.12 %
- Errores: 0 (0.00 %)
- Mediana: 588 ms · p95: 1257 ms · p99: 1915 ms · máximo: 3292 ms

## Por petición

| Petición | Cantidad | Errores | Mediana | p95 | p99 | Máximo |
|---|---:|---:|---:|---:|---:|---:|
| GET /ofertas | 1592 | 0 | 909 ms | 1647 ms | 2197 ms | 2368 ms |
| GET /postulaciones | 1272 | 0 | 477 ms | 850 ms | 1225 ms | 1392 ms |
| GET /notificaciones | 808 | 0 | 616 ms | 1128 ms | 1523 ms | 1766 ms |
| GET /estudiantes/yo | 371 | 0 | 447 ms | 913 ms | 1201 ms | 1387 ms |
| GET /auth/yo | 339 | 0 | 460 ms | 675 ms | 1065 ms | 1372 ms |
| GET /ofertas (filtro) | 328 | 0 | 922 ms | 1588 ms | 2198 ms | 2311 ms |
| POST /auth/login | 100 | 0 | 522 ms | 1206 ms | 1233 ms | 1358 ms |
| GET /postulaciones?estado | 100 | 0 | 532 ms | 1033 ms | 1414 ms | 1463 ms |
| POST /ofertas/:id/postulaciones | 80 | 0 | 1155 ms | 2930 ms | 3292 ms | 3292 ms |
| GET /convenios | 79 | 0 | 471 ms | 904 ms | 1269 ms | 1269 ms |
| GET /reportes/resumen | 60 | 0 | 816 ms | 1206 ms | 1541 ms | 1541 ms |
| GET /empresas | 41 | 0 | 506 ms | 1037 ms | 1191 ms | 1191 ms |
| GET /reportes/filtros | 38 | 0 | 658 ms | 1255 ms | 1281 ms | 1281 ms |
| GET /usuarios | 28 | 0 | 517 ms | 1187 ms | 1210 ms | 1210 ms |
