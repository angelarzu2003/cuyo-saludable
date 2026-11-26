# Auditoría de la API: resultado de cada caso, antes y después de las correcciones

Los **mismos 40 casos** de `docs/auditoria/pruebas-api.py`, ejecutados sobre la API de la v2.0.0 (último commit antes de la auditoría) y sobre la v3.0.0. Ambas usan la base de prueba `cuyo_app_test`.

| # | Área | Caso | Esperado | v2.0.0 | v3.0.0 |
|---|---|---|---|---|---|
| 1 | Servicio | GET /health sin token responde y la base está bien | 200 | PASA (200) | PASA (200) |
| 2 | Seguridad | Login con contraseña incorrecta | 401 | PASA (401) | PASA (401) |
| 3 | Seguridad | Login con la contraseña correcta rodeada de espacios (no es la contraseña) | 401 | **FALLA (200)** | PASA (401) |
| 4 | Validación | Login con email de tipo arreglo (no texto) | 400 | **FALLA (500)** | PASA (400) |
| 5 | Validación | Login sin contraseña | 400 | PASA (400) | PASA (400) |
| 6 | Validación | Cuerpo que no es JSON | 400 | PASA (400) | PASA (400) |
| 7 | Seguridad | Token vencido | 401 | PASA (401) | PASA (401) |
| 8 | Seguridad | Login correcto devuelve un token aleatorio de 64 caracteres hex | 200 | PASA (200) | PASA (200) |
| 9 | Mantenimiento | Al iniciar sesión se borran los tokens vencidos | 0 | **FALLA (1)** | PASA (0) |
| 10 | Seguridad | GET /cuyos sin token | 401 | PASA (401) | PASA (401) |
| 11 | Seguridad | GET /cuyos con un token inventado | 401 | PASA (401) | PASA (401) |
| 12 | Cuyos | Crear un cuyo válido | 201 | PASA (201) | PASA (201) |
| 13 | Rutas | GET /cuyos/{id} devuelve ESE cuyo (no la lista) | 200 | **FALLA (200)** | PASA (200) |
| 14 | Cuyos | Editar el cuyo (PUT /cuyos/{id}) | 200 | **FALLA (400)** | PASA (200) |
| 15 | Cuyos | Editar un cuyo que no existe | 404 | **FALLA (400)** | PASA (404) |
| 16 | Validación | Crear con nombre de tipo arreglo (no texto) | 400 | **FALLA (500)** | PASA (400) |
| 17 | Validación | Crear con todos los campos inválidos (informa todos los errores) | 400 | PASA (400) | PASA (400) |
| 18 | Seguridad | Inyección SQL en el nombre: se guarda como texto y la tabla sigue intacta | 201 | PASA (201) | PASA (201) |
| 19 | Validación | Foto que dice ser PNG pero no es una imagen | 400 | PASA (400) | PASA (400) |
| 20 | Validación | Foto de más de 512 KB | 400 | PASA (400) | PASA (400) |
| 21 | Sincronización | Reenviar un cuyo con el mismo client_id no lo duplica | 200 | PASA (200) | PASA (200) |
| 22 | Validación | client_id con formato inválido | 400 | PASA (400) | PASA (400) |
| 23 | Seguridad | Otro usuario no puede ver mi cuyo | 404 | **FALLA (200)** | PASA (404) |
| 24 | Seguridad | Otro usuario no puede borrar mi cuyo | 404 | **FALLA (400)** | PASA (404) |
| 25 | Seguridad | La lista del otro usuario no incluye mis cuyos | 200 | PASA (200) | PASA (200) |
| 26 | Evaluaciones | Evaluar una dieta válida (puntaje, nivel y recomendaciones) | 201 | PASA (201) | PASA (201) |
| 27 | Validación | Evaluar sin alimentos | 400 | PASA (400) | PASA (400) |
| 28 | Validación | Evaluar con un alimento que no existe | 400 | PASA (400) | PASA (400) |
| 29 | Validación | Evaluar con cantidad 0 | 400 | PASA (400) | PASA (400) |
| 30 | Seguridad | Otro usuario no puede evaluar mi cuyo | 404 | PASA (404) | PASA (404) |
| 31 | Evaluaciones | Detalle de la evaluación (GET /evaluations/{id}) | 200 | **FALLA (200)** | PASA (200) |
| 32 | Rutas | Historial de un cuyo (GET /cuyos/{id}/evaluations) solo trae sus evaluaciones | 200 | **FALLA (200)** | PASA (200) |
| 33 | Evaluaciones | Eliminar una evaluación (después ya no existe) | 200 | **FALLA (400)** | PASA (200) |
| 34 | Cuyos | Eliminar un cuyo borra también sus evaluaciones (cascada) | 200 | **FALLA (400)** | PASA (200) |
| 35 | Rutas | Método no permitido (PATCH /cuyos) | 405 | PASA (405) | PASA (405) |
| 36 | Rutas | Ruta inexistente responde 404 en JSON | 404 | PASA (404) | PASA (404) |
| 37 | Rutas | El historial de un cuyo es solo de lectura (POST no existe) | 404 | PASA (404) | PASA (404) |
| 38 | Seguridad | Cerrar sesión invalida el token | 200 | PASA (200) | PASA (200) |
| 39 | Servicio | /health detecta una base de datos de una versión anterior | 503 | **FALLA (200)** | PASA (503) |
| 40 | Servicio | /health vuelve a responder bien con el esquema correcto | 200 | **FALLA (200)** | PASA (200) |

**v2.0.0: 25 de 40 casos pasan · v3.0.0: 40 de 40 casos pasan.**

Nota: el caso "/health vuelve a responder bien con el esquema correcto" falla en la v2.0.0 solo porque espera la versión 3.0.0; no es un error de la API.
