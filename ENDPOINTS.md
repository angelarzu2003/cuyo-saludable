# Documentación de endpoints — API REST Cuyo Saludable v2.0.0

Referencia completa del servicio web que consume la app. Todos los ejemplos son **respuestas reales** obtenidas llamando a la API v2.0.0 (las fotos y los tokens se acortan para que se lean mejor).

## Convenciones generales

| Concepto | Valor |
|---|---|
| **URL base** | `http://<servidor>/proyecto/api` · en XAMPP: `http://localhost/proyecto/api` · desde el emulador Android: `http://10.0.2.2/proyecto/api` |
| **Formato** | JSON en UTF-8, tanto en el cuerpo de la petición (`Content-Type: application/json`) como en la respuesta |
| **Autenticación** | `Authorization: Bearer <token>`. El token se obtiene en `POST /auth/login` y dura **7 días** |
| **Estilo** | REST por recurso: el método HTTP indica la acción (`GET` leer, `POST` crear, `PUT` actualizar, `DELETE` eliminar) |
| **Rutas** | Las define `api/.htaccess` (Apache `mod_rewrite`): `/cuyos/5` llega a `cuyos.php?id=5`. Las URLs antiguas `*.php?id=` siguen funcionando |
| **CORS** | `Access-Control-Allow-Origin: *`; las peticiones `OPTIONS` (preflight) responden 200 |
| **Privacidad de datos** | Cada usuario solo ve y modifica **sus** cuyos y evaluaciones. Un recurso de otro usuario responde `404`, igual que uno inexistente |

### Formato de las respuestas

Todas las respuestas comparten el mismo "sobre":

```json
{ "success": true, "...": "datos propios del endpoint" }
```

```json
{ "success": false, "message": "Texto listo para mostrar al usuario" }
```

### Códigos de estado

| Código | Significado | Ejemplo de `message` |
|---|---|---|
| `200` | Correcto | — |
| `201` | Recurso creado | — |
| `400` | Datos inválidos (se listan **todos** los errores juntos) | "El peso debe estar entre 50 y 3000 gramos" |
| `401` | Credenciales inválidas, o token ausente, inválido o expirado | "Sesión inválida o expirada" |
| `403` | Usuario inactivo, o acceso a un archivo interno de la API | "Usuario inactivo" |
| `404` | El recurso no existe (o es de otro usuario), o la ruta no existe | "El cuyo no existe" · "Ruta no encontrada" |
| `405` | Método HTTP no permitido en esa ruta | "Método no permitido" |
| `500` | Error del servidor (sin detalles internos; el detalle queda en el log de PHP) | "Error del servidor" |

### Idempotencia: `client_id`

`POST /cuyos` y `POST /evaluations` aceptan un campo opcional **`client_id`** (UUID que genera la app). Si la app reenvía una creación que el servidor ya guardó (por ejemplo, se perdió la respuesta por falta de señal), el servidor reconoce el `client_id` y responde **`200` con el registro existente** en lugar de crear un duplicado. Sin `client_id`, el comportamiento es el normal.

---

## Índice de endpoints

| # | Método | Ruta | Token | Descripción | Éxito |
|---|---|---|:-:|---|:-:|
| 1 | GET | `/health` | No | Estado del servicio y de la base de datos | 200 |
| 2 | POST | `/auth/login` | No | Inicia sesión y devuelve un token | 200 |
| 3 | POST | `/auth/logout` | Sí | Invalida el token | 200 |
| 4 | GET | `/foods` | Sí | Catálogo de alimentos | 200 |
| 5 | GET | `/cuyos` | Sí | Lista de cuyos del usuario (con foto y último puntaje) | 200 |
| 6 | GET | `/cuyos/{id}` | Sí | Un cuyo | 200 |
| 7 | POST | `/cuyos` | Sí | Registra un cuyo (con foto opcional) | 201 |
| 8 | PUT | `/cuyos/{id}` | Sí | Actualiza un cuyo | 200 |
| 9 | DELETE | `/cuyos/{id}` | Sí | Elimina el cuyo y sus evaluaciones | 200 |
| 10 | GET | `/cuyos/{id}/evaluations` | Sí | Historial de un cuyo | 200 |
| 11 | GET | `/evaluations` | Sí | Historial del usuario (50 más recientes) | 200 |
| 12 | GET | `/evaluations/{id}` | Sí | Detalle: alimentos y recomendaciones | 200 |
| 13 | POST | `/evaluations` | Sí | Evalúa una dieta y la guarda | 201 |
| 14 | DELETE | `/evaluations/{id}` | Sí | Elimina una evaluación | 200 |

**CRUD remoto:** cuyos (crear, leer, actualizar y eliminar) y evaluaciones (crear, leer y eliminar).

---

## 1. `GET /health`

Comprueba que el servicio responde y que hay conexión con MySQL. No requiere token. La app lo usa en **Perfil → Probar conexión**, en el login (**Servidor**) y como **latido** para detectar que el servidor volvió.

**Respuesta `200`:**

```json
{ "success": true, "service": "Cuyo Saludable API", "version": "2.0.0", "database": "ok", "server_time": "2026-11-06T17:22:56+01:00" }
```

**Errores:** `500` si MySQL no responde ("Error de conexión a la base de datos").

## 2. `POST /auth/login`

Inicia sesión. Genera un token aleatorio de 64 caracteres (`random_bytes(32)`) válido 7 días. La contraseña se verifica contra su hash bcrypt.

| Campo | Tipo | Obligatorio | Regla |
|---|---|:-:|---|
| `email` | string | Sí | Email registrado |
| `password` | string | Sí | — |

```json
{ "email": "demo@correo.com", "password": "123456" }
```

**Respuesta `200`:**

```json
{
  "success": true,
  "message": "Login exitoso",
  "token": "864df6caa56048afb7659455ff9664c5…",
  "expires_at": "2026-11-13 17:22:56",
  "user": { "id": 1, "name": "Usuario Demo", "email": "demo@correo.com" }
}
```

**Errores:** `400` faltan datos · `401` "Credenciales inválidas" · `403` usuario inactivo.

## 3. `POST /auth/logout`

Elimina el token del servidor. La app además borra la sesión, la caché y la cola local.

**Respuesta `200`:** `{ "success": true, "message": "Sesión cerrada" }`

## 4. `GET /foods`

Catálogo de los 20 alimentos que se pueden evaluar, agrupados por categoría (`heno`, `agua`, `verdura`, `pellet`, `fruta`, `prohibido`).

**Respuesta `200`** (extracto; `emoji` se muestra con su código Unicode):

```json
{
  "success": true,
  "foods": [
    { "id": 1, "name": "Heno", "emoji": "\ud83c\udf3e", "category": "heno", "portion_size": "1 puñado grande", "vitamin_c_mg": 0 },
    { "id": 3, "name": "Pimiento", "emoji": "\ud83e\uded1", "category": "verdura", "portion_size": "1 tira (20 g)", "vitamin_c_mg": 25 }
  ]
}
```

## 5. `GET /cuyos`

Lista los cuyos del usuario, ordenados por nombre, con su **foto** (data URL o `null`) y el puntaje y nivel de su **última evaluación**.

**Respuesta `200`:**

```json
{
  "success": true,
  "cuyos": [
    { "id": 2, "name": "Coco", "sex": "macho", "age_months": 5, "weight_g": 620, "photo": null, "last_score": null, "last_level": null },
    { "id": 1, "name": "Pelusa", "sex": "hembra", "age_months": 14, "weight_g": 950, "photo": null, "last_score": null, "last_level": null }
  ]
}
```

## 6. `GET /cuyos/{id}`

**Respuesta `200`:**

```json
{ "success": true, "cuyo": { "id": 1, "name": "Pelusa", "sex": "hembra", "age_months": 14, "weight_g": 950, "photo": null, "last_score": null, "last_level": null } }
```

**Errores:** `404` "El cuyo no existe" (no existe o es de otro usuario).

## 7. `POST /cuyos`

Registra un cuyo.

| Campo | Tipo | Obligatorio | Regla |
|---|---|:-:|---|
| `name` | string | Sí | 1 a 50 caracteres |
| `sex` | string | Sí | `macho` o `hembra` |
| `age_months` | entero | Sí | 0 a 120 |
| `weight_g` | entero | Sí | 50 a 3000 |
| `photo` | string \| null | No | Data URL de una imagen **JPG, PNG o WEBP de máximo 512 KB**. Se verifica que los bytes sean realmente una imagen del tipo declarado |
| `client_id` | string | No | UUID para reintentos sin duplicados (ver *Idempotencia*) |

```json
{ "name": "Copito", "sex": "macho", "age_months": 3, "weight_g": 450,
  "photo": "data:image/jpeg;base64,/9j/4AA…", "client_id": "6f1c2a9e-0b7d-4c1e-9a52-3d8e7f4b1c20" }
```

**Respuesta `201`:**

```json
{ "success": true, "cuyo": { "id": 3, "name": "Copito", "sex": "macho", "age_months": 3, "weight_g": 450,
  "photo": "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABA…", "last_score": null, "last_level": null } }
```

**Reintento con el mismo `client_id` → `200`** con el mismo cuyo (`"id": 3`): no se crea otro.

**Error `400`** (todos los errores juntos):

```json
{ "success": false, "message": "El nombre es obligatorio (máx. 50 caracteres). El sexo debe ser macho o hembra. La edad debe estar entre 0 y 120 meses. El peso debe estar entre 50 y 3000 gramos" }
```

Foto inválida: `400` "La foto debe ser una imagen JPG, PNG o WEBP de máximo 512 KB".

## 8. `PUT /cuyos/{id}`

Actualiza un cuyo. Mismo cuerpo que `POST /cuyos` (sin `client_id`). La **foto solo cambia si el campo `photo` viene** en el cuerpo: si no viene, se conserva; `"photo": null` la quita.

```json
{ "name": "Copito", "sex": "macho", "age_months": 4, "weight_g": 520 }
```

**Respuesta `200`:** el cuyo actualizado (conserva su foto).

**Errores:** `400` validación · `404` el cuyo no existe.

## 9. `DELETE /cuyos/{id}`

Elimina el cuyo. Sus evaluaciones y los alimentos de cada una se eliminan solos (`ON DELETE CASCADE`).

**Respuesta `200`:** `{ "success": true, "message": "Cuyo eliminado" }` · **Errores:** `404`.

## 10. `GET /cuyos/{id}/evaluations`

Historial de un cuyo (sub-recurso de solo lectura; equivale a `GET /evaluations?cuyo_id={id}`).

**Respuesta `200`:**

```json
{ "success": true, "evaluations": [
  { "id": 1, "cuyo_id": 3, "cuyo_name": "Copito", "score": 100, "level": "excelente", "created_at": "2026-11-06 10:22:56" }
] }
```

## 11. `GET /evaluations`

Historial de todos los cuyos del usuario, de la más reciente a la más antigua, **máximo 50**. Mismo formato que el anterior.

## 12. `GET /evaluations/{id}`

Detalle de una evaluación: puntaje, nivel, recomendaciones (`feedback`) y alimentos que comió. Las recomendaciones no se guardan: se recalculan a partir de los alimentos con las reglas de `diet_evaluator.php`.

**Respuesta `200`** (extracto):

```json
{
  "success": true,
  "evaluation": {
    "id": 1, "cuyo_id": 3, "cuyo_name": "Copito", "score": 100, "level": "excelente", "created_at": "2026-11-06 10:22:56",
    "feedback": [
      { "type": "ok", "text": "Tiene heno, la base de su dieta y clave para desgastar sus dientes." },
      { "type": "ok", "text": "Tiene agua fresca disponible." },
      { "type": "ok", "text": "Cantidad de verduras adecuada." }
    ],
    "items": [
      { "name": "Heno", "emoji": "\ud83c\udf3e", "quantity": 3 },
      { "name": "Agua fresca", "emoji": "\ud83d\udca7", "quantity": 1 },
      { "name": "Pimiento", "emoji": "\ud83e\uded1", "quantity": 2 }
    ]
  }
}
```

`feedback.type`: `ok` (bien), `warning` (mejorable) o `danger` (peligroso). **Errores:** `404`.

## 13. `POST /evaluations`

Evalúa la dieta de un cuyo y la guarda en una **transacción** (la evaluación y sus alimentos se guardan todos o ninguno).

| Campo | Tipo | Obligatorio | Regla |
|---|---|:-:|---|
| `cuyo_id` | entero | Sí | Un cuyo del usuario |
| `items` | arreglo | Sí | Al menos 1 alimento: `{ "food_id", "quantity" }`, cantidad de 1 a 10 |
| `client_id` | string | No | UUID para reintentos sin duplicados |

```json
{ "cuyo_id": 3, "items": [ { "food_id": 1, "quantity": 3 }, { "food_id": 2, "quantity": 1 }, { "food_id": 3, "quantity": 2 },
  { "food_id": 4, "quantity": 2 }, { "food_id": 10, "quantity": 1 } ], "client_id": "b3e1d7c4-5a2f-4e8b-9c61-0f2a7d9e4b13" }
```

**Respuesta `201`:** la evaluación completa, igual que `GET /evaluations/{id}` (en el ejemplo, `"score": 100, "level": "excelente"`).

**Reglas del puntaje** (se parte de 100): sin heno −35 · sin agua −20 · verduras fuera de 3–6 porciones −15/−10 · vitamina C menor a 10 mg −15 · pellets: ninguno −5 / más de 2 −10 · más de 2 porciones de fruta −10 · cada alimento prohibido −25. **Nivel:** ≥ 85 excelente · ≥ 60 buena · ≥ 35 regular · < 35 peligro.

**Errores:** `400` "Selecciona al menos un alimento" · `400` "Alimento o cantidad no válidos" · `404` "El cuyo no existe".

## 14. `DELETE /evaluations/{id}`

**Respuesta `200`:** `{ "success": true, "message": "Evaluación eliminada" }` · **Errores:** `404`.

---

## Errores comunes (respuestas reales)

| Petición | Código | Respuesta |
|---|:-:|---|
| `POST /auth/login` con contraseña incorrecta | 401 | `{ "success": false, "message": "Credenciales inválidas" }` |
| `GET /cuyos` sin token | 401 | `{ "success": false, "message": "Sesión inválida o expirada" }` |
| `GET /cuyos/999` | 404 | `{ "success": false, "message": "El cuyo no existe" }` |
| `PATCH /cuyos/1` | 405 | `{ "success": false, "message": "Método no permitido" }` |
| `GET /no-existe` | 404 | `{ "success": false, "message": "Ruta no encontrada" }` |
| `POST /evaluations` sin alimentos | 400 | `{ "success": false, "message": "Selecciona al menos un alimento" }` |

## Cómo consume la app estos endpoints

- Todas las rutas están en `ionic-app/src/app/core/api-endpoints.ts` (`ENDPOINTS`) y los tipos de cada respuesta en `src/app/interfaces/api.interface.ts`.
- `ApiService` hace las peticiones con `HttpClient`; los interceptores agregan el token, muestran la barra de carga y convierten cada error en un `ApiError` con su mensaje.
- Las lecturas se guardan en el dispositivo (caché) y las escrituras sin conexión van a una cola que se envía al reconectar, usando `client_id` (ver `SINCRONIZACION.md`).

## Probar la API

```bash
# Estado del servicio
curl http://localhost/proyecto/api/health

# Iniciar sesión y guardar el token
TOKEN=$(curl -s -X POST http://localhost/proyecto/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@correo.com","password":"123456"}' | php -r 'echo json_decode(stream_get_contents(STDIN))->token;')

# Listar cuyos
curl http://localhost/proyecto/api/cuyos -H "Authorization: Bearer $TOKEN"

# Registrar un cuyo
curl -X POST http://localhost/proyecto/api/cuyos -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"name":"Copito","sex":"macho","age_months":3,"weight_g":450}'
```

Todos los ejemplos de este documento se obtuvieron con un script que recorre los 14 endpoints y los casos de error contra la API v2.0.0 (22 llamadas, todas con el código esperado).
