# Prueba de carga RNF-02

- Fecha: 25/11/2026, 9:36:23 p. m.
- Usuarios simultáneos: 100 (80 estudiantes, 12 de empresa, 8 de coordinación)
- Duración: 10 s de ingreso escalonado y 60 s de uso; pausa media entre acciones de 1000 ms
- Equipo: DESKTOP-4NF0MTM, Node v26.13.1, API y base de datos en el mismo equipo

## Resultado

**CUMPLE** RNF-02: el percentil 95 es 275 ms (límite 2000 ms).

- Peticiones: 6270 (87.8 por segundo)
- Respondidas en menos de 2 s: 100.00 %
- Errores: 0 (0.00 %)
- Mediana: 43 ms · p95: 275 ms · p99: 467 ms · máximo: 658 ms

## Por petición

| Petición | Cantidad | Errores | Mediana | p95 | p99 | Máximo |
|---|---:|---:|---:|---:|---:|---:|
| GET /ofertas | 1857 | 0 | 56 ms | 337 ms | 571 ms | 658 ms |
| GET /postulaciones | 1577 | 0 | 38 ms | 215 ms | 366 ms | 517 ms |
| GET /notificaciones | 967 | 0 | 27 ms | 170 ms | 379 ms | 477 ms |
| GET /auth/yo | 447 | 0 | 25 ms | 153 ms | 338 ms | 429 ms |
| GET /estudiantes/yo | 446 | 0 | 24 ms | 126 ms | 299 ms | 424 ms |
| GET /ofertas (filtro) | 373 | 0 | 50 ms | 332 ms | 589 ms | 638 ms |
| GET /postulaciones?estado | 118 | 0 | 95 ms | 341 ms | 510 ms | 515 ms |
| POST /auth/login | 100 | 0 | 304 ms | 481 ms | 526 ms | 604 ms |
| GET /convenios | 99 | 0 | 25 ms | 158 ms | 338 ms | 338 ms |
| GET /reportes/resumen | 90 | 0 | 108 ms | 343 ms | 436 ms | 436 ms |
| POST /ofertas/:id/postulaciones | 80 | 0 | 75 ms | 390 ms | 517 ms | 517 ms |
| GET /reportes/filtros | 48 | 0 | 32 ms | 82 ms | 316 ms | 316 ms |
| GET /empresas | 39 | 0 | 26 ms | 304 ms | 307 ms | 307 ms |
| GET /usuarios | 29 | 0 | 47 ms | 131 ms | 374 ms | 374 ms |
