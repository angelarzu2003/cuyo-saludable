# Cuyo Saludable — v3.0.0

Aplicación móvil/web hecha con **Ionic + Angular** para registrar a tus cuyos (cobayas) y evaluar si su dieta diaria es saludable.
El usuario arma el menú del día como un "carrito" de alimentos, y el backend calcula un **puntaje de 0 a 100** con recomendaciones.
Cada evaluación se guarda en una base de datos MySQL. La app sigue funcionando **sin conexión** (también para crear, editar y eliminar) y sincroniza sola al reconectar.

> **Unidad II, cliente móvil + servicio web:** el diagrama Cliente → API → BD, los endpoints, los métodos HTTP, el modelo JSON, el servicio Angular
> y la explicación de la arquitectura están en **[`ARQUITECTURA.md`](ARQUITECTURA.md)**. La evidencia de uso de IA está en la [bitácora, Sesión 5](BITACORA_IA.md).
>
> **Conexión con la API REST:** GET, POST, PUT y DELETE, servicios Angular, manejo de errores, loading, **27 capturas y un video**
> en **[`EVIDENCIAS.md`](EVIDENCIAS.md)**.
>
> **Información local y remota (Unidades I + II):** persistencia local, consulta remota, sincronización, pérdida y recuperación de internet,
> indicador online/offline, **diagramas del proceso de sincronización** y 18 capturas en **[`SINCRONIZACION.md`](SINCRONIZACION.md)**.
>
> **Multimedia:** foto de cada cuyo con la **cámara o la galería** (`@capacitor/camera`) y **gráfica interactiva** de la evolución de su dieta,
> con evidencia en el **emulador Android** (APK) y video en **[`MULTIMEDIA.md`](MULTIMEDIA.md)**.
>
> **Documentación de endpoints:** los 14 endpoints de la API con sus cuerpos, respuestas reales y errores en **[`ENDPOINTS.md`](ENDPOINTS.md)**.
>
> **Geolocalización (v2.1.0):** ubicación real con `@capacitor/geolocation`, permisos bien solicitados, coordenadas y mapa, **clima local y riesgo de calor o frío para los cuyos**, manejo de permisos rechazados, con video en el emulador en **[`GEOLOCALIZACION.md`](GEOLOCALIZACION.md)**.
>
> **Sensores (v2.2.0):** acelerómetro, giroscopio y orientación con `@capacitor/motion`, y vibración con `@capacitor/haptics`. Pestaña **Traslado**: mide las sacudidas y la inclinación de la transportadora en el viaje al veterinario, con datos en vivo, la explicación de cada evento, video en el emulador, el prompt de investigación y su validación, en **[`SENSORES.md`](SENSORES.md)**.
>
> **Integración final y auditoría (v3.0.0):** todo integrado en una sola app. Auditoría técnica del código hecho con IA: pruebas realizadas, 15 errores encontrados y corregidos, identificación del código generado con IA y un ejemplo real de código incorrecto de la IA, en **[`AUDITORIA.md`](AUDITORIA.md)**.
>
> **Reglas de contexto (v2.3.0):** la app cambia según 5 variables (conexión, zona respecto a la casa de los cuyos, clima de la casa, batería y traslado) con 4 reglas de decisión: clima de la casa en vivo, alerta de calor o frío, sugerir el modo traslado y ahorro de batería. Incluye el diagrama de reglas y 5 escenarios probados en el emulador, en **[`REGLAS_CONTEXTO.md`](REGLAS_CONTEXTO.md)**.

| Capa       | Tecnología                                                            |
|------------|-----------------------------------------------------------------------|
| Frontend   | Ionic 9 · Angular 22 (componentes standalone + signals) · HttpClient  |
| Backend    | PHP 8 (API REST en JSON, rutas con mod_rewrite) · PDO                 |
| Base datos | MySQL / MariaDB (XAMPP)                                               |
| Offline    | Caché local + cola de sincronización (outbox) + latido de conexión + Service Worker |
| Móvil      | Capacitor 8 (Android) · `@capacitor/camera` (cámara y galería)       |
| Gráficos   | Gráfica SVG propia, animada e interactiva                             |
| Pruebas    | Vitest (unitarias) · Playwright (de punta a punta, manual)            |

---

## Versión 2.0: qué incluye y dónde está

La versión 2.0 integra todo lo desarrollado en el curso en una sola aplicación funcional.

| Requisito | Cómo se cumple | Dónde verlo |
|---|---|---|
| **Todo lo desarrollado en Unidad I** | App Ionic con login, 4 pestañas, formularios, modelo de datos, CRUD, validaciones y operación sin conexión | [Requisitos de la Unidad I](#requisitos-de-la-entrega-y-dónde-se-cumplen) · [Navegación](#navegación) · [Modelo de datos](#modelo-de-datos) |
| **Arquitectura Cliente-Servidor** | App Ionic (cliente) → API REST en PHP (servidor) → MySQL, en 3 capas y sin estado | [`ARQUITECTURA.md`](ARQUITECTURA.md) |
| **API REST** | 14 endpoints por recurso, JSON, token Bearer, códigos HTTP, CORS | [`ENDPOINTS.md`](ENDPOINTS.md) · `api/` |
| **CRUD remoto** | Cuyos: crear, leer, editar y eliminar · Evaluaciones: crear, leer y eliminar, todo contra la API | [`EVIDENCIAS.md`](EVIDENCIAS.md) · demo v2.0 |
| **Persistencia local** | `localStorage`: sesión, copia de cada consulta, cola de cambios pendientes; Service Worker para los archivos | [`SINCRONIZACION.md`](SINCRONIZACION.md#1-persistencia-local) |
| **Sincronización** | Cola *outbox*, subida en orden, ids temporales, `client_id` (sin duplicados), descarga al reconectar | [`SINCRONIZACION.md`](SINCRONIZACION.md#3-sincronización-de-información) |
| **Manejo de errores de red** | Detección sin internet / servidor caído, latido `GET /health`, errores tipados, mensajes claros, caché | [Manejo de errores](#manejo-de-errores) · [`SINCRONIZACION.md`](SINCRONIZACION.md#4-manejo-de-pérdida-de-internet) |
| **Elemento multimedia** | Foto del cuyo con cámara o galería (`@capacitor/camera`) + gráfica interactiva del puntaje | [`MULTIMEDIA.md`](MULTIMEDIA.md) |
| **Interfaz funcional** | Ionic responsivo (celular, tableta, PC), indicador de conexión, recorrido completo en el emulador | `docs/v2/capturas/` · `docs/multimedia/capturas-web/` |
| **Repositorio** | Git con un commit y un tag por versión: `v1.0.0` → `v1.2.0` → `v1.3.0` → `v1.4.0` → **`v2.0.0`** | `git log --oneline` · `git tag` |
| **APK / demostración** | APK compilado (`versionName 2.0.0`) y probado en el emulador Android 16; video de 1 min 54 s | `docs/v2/video/demo-cuyo-saludable-v2.mp4` · [Generar el APK](#generar-el-apk-android) |
| **Documentación de endpoints** | Referencia de los 14 endpoints con cuerpos, respuestas reales y errores | [`ENDPOINTS.md`](ENDPOINTS.md) |
| **Bitácora de IA** | 9 sesiones con prompts, decisiones, problemas y verificación | [`BITACORA_IA.md`](BITACORA_IA.md) |

### Demostración en el emulador Android

`docs/v2/generar-demo-android.mjs` instala el APK y hace un recorrido completo (grabado en `docs/v2/video/demo-cuyo-saludable-v2.mp4`):

1. Login configurando el servidor
2. Lista de cuyos (`GET /cuyos`)
3. Registrar un cuyo con foto de la galería (`POST /cuyos`)
4. Evaluar su dieta (`POST /evaluations`)
5. Gráfica interactiva
6. Editar un cuyo (`PUT /cuyos/{id}`)
7. **Modo avión:** cambio guardado en el dispositivo
8. Al volver la red, **sincronización automática**
9. Eliminar con confirmación (`DELETE /cuyos/{id}`)
10. Perfil con la versión 2.0.0

| Login | Crear con foto | Sin conexión | Sincronizado | Perfil |
|:--:|:--:|:--:|:--:|:--:|
| ![](docs/v2/capturas/01-login.png) | ![](docs/v2/capturas/04-crear.png) | ![](docs/v2/capturas/10-cambio-offline.png) | ![](docs/v2/capturas/11-sincronizado.png) | ![](docs/v2/capturas/13-perfil.png) |

---

## Requisitos de la entrega y dónde se cumplen

| Requisito                     | Implementación                                                                                                     |
|-------------------------------|---------------------------------------------------------------------------------------------------------------------|
| Proyecto Ionic funcional      | `ionic-app/`, ya compilado en `app/` y servido por XAMPP                                                            |
| Navegación                    | Login + 4 pestañas (Mis cuyos, Evaluar, Historial, Perfil) + páginas de detalle y formulario. Ver [mapa](#navegación) |
| Modelo de datos               | 6 tablas relacionadas ([diagrama](#modelo-de-datos)) + todas las interfaces TypeScript juntas en `src/app/interfaces/` |
| CRUD                          | **Cuyos**: crear, leer, editar y eliminar. **Evaluaciones**: crear, leer y eliminar                                  |
| Persistencia                  | MySQL en el servidor; `localStorage` en el dispositivo (sesión, caché, cola de sincronización). Ver [`SINCRONIZACION.md`](SINCRONIZACION.md#1-persistencia-local) |
| Manejo de errores             | Validaciones en front y back, errores tipados (`ApiError`), sesión expirada, manejador global. Ver [detalle](#manejo-de-errores) |
| Operación offline             | Lectura desde caché; **todas** las escrituras en cola con sincronización automática; app disponible sin red. Ver [detalle](#operación-offline) |
| Repositorio Git               | Historial de commits por etapa y un tag por versión (`v1.0.0` … `v2.0.0`)                                           |
| APK o ejecución demostrable   | Ejecución en XAMPP (`http://localhost/proyecto`) y APK probado en el emulador Android (`ionic-app/android/`)          |
| README.md                     | Este archivo                                                                                                        |
| Bitácora de desarrollo con IA | [`BITACORA_IA.md`](BITACORA_IA.md)                                                                                  |
| **Unidad II:** cliente móvil conectado a un servicio web | [`ARQUITECTURA.md`](ARQUITECTURA.md): diagrama, endpoints, métodos HTTP, modelo JSON, servicio Angular y arquitectura |
| **Conectar Ionic con una API REST:** GET, POST, PUT, DELETE, servicios, errores, loading, capturas/video | [`EVIDENCIAS.md`](EVIDENCIAS.md) · capturas en `docs/evidencias/` · tag `v1.2.0` |
| **Información local y remota:** persistencia local, consulta remota, sincronización, pérdida de internet, recuperación de conexión, estado offline/online visible, diagrama de sincronización | [`SINCRONIZACION.md`](SINCRONIZACION.md) · capturas en `docs/sincronizacion/` · v1.3.0 |
| **Multimedia o interacción gráfica:** funcionalidad integrada, interfaz responsiva, evidencia en emulador, código, video, registro con IA | [`MULTIMEDIA.md`](MULTIMEDIA.md) · capturas y video en `docs/multimedia/` · v1.4.0 |
| **Geolocalización real:** permisos, latitud y longitud, coordenadas visibles, funcionalidad basada en ubicación, errores y permisos rechazados, evidencia en dispositivo | [`GEOLOCALIZACION.md`](GEOLOCALIZACION.md) · capturas y video en `docs/geolocalizacion/` · v2.1.0 |
| **Sensores del dispositivo:** aplicación leyendo el sensor, datos en pantalla, explicación del evento, código, video en dispositivo, prompt de investigación y validación | [`SENSORES.md`](SENSORES.md) · capturas y video en `docs/sensores/` · v2.2.0 |
| **Integración final y auditoría:** aplicación integrada, pruebas, errores, correcciones, código generado con IA, ejemplo de código incorrecto, repositorio y APK | [`AUDITORIA.md`](AUDITORIA.md) · pruebas en `docs/auditoria/` · v3.0.0 |
| **Reglas de contexto:** variables de contexto, reglas de decisión, código funcional, diagrama de reglas, escenarios de prueba, documento sobre cómo ayudó la IA | [`REGLAS_CONTEXTO.md`](REGLAS_CONTEXTO.md) · diagrama, capturas, videos y documento de la IA en `docs/reglas/` · v2.3.0 |

---

## Cómo ejecutar (solo XAMPP, sin Node)

La app ya viene **compilada** en la carpeta `app/`. Apache sirve tanto el frontend como la API.

1. Copia la carpeta del proyecto a `C:\xampp\htdocs\proyecto`.
   El nombre **`proyecto`** es obligatorio, porque la app busca sus archivos en `/proyecto/app/`. No hace falta copiar `ionic-app/node_modules`.
2. En el panel de XAMPP, enciende **Apache** y **MySQL**.
3. Importa la base de datos: en phpMyAdmin (`http://localhost/phpmyadmin`) ve a **Importar** y elige `sql/cuyo_app.sql`.
   **Atención:** el script borra y vuelve a crear la base `cuyo_app`. Si ya tienes la base de una versión anterior y quieres **conservar tus datos**, importa en su lugar las migraciones que te falten: `sql/migracion_v1.3.0.sql` y luego `sql/migracion_v1.4.0.sql` (la v2.0 no cambia la base). Si importas desde la consola, usa `mysql --default-character-set=utf8mb4` para que los acentos y emojis de los alimentos no se dañen.
4. Abre **http://localhost/proyecto**

**Usuario de prueba:** `demo@correo.com` / `123456`. Ya tiene dos cuyos registrados: Pelusa y Coco.

| URL                                  | Qué es                     |
|--------------------------------------|----------------------------|
| `http://localhost/proyecto`          | Redirige a la app          |
| `http://localhost/proyecto/app/`     | Frontend compilado (Ionic) |
| `http://localhost/proyecto/api/...`  | API REST (ej. `/api/health`) |

---

## Estructura del proyecto

```
proyecto/
├── index.php                      # Redirige /proyecto -> /proyecto/app/
├── app/                           # Frontend COMPILADO (lo sirve Apache). Se genera con "npm run build"
├── ARQUITECTURA.md                # Unidad II: cliente móvil ↔ servicio web
├── EVIDENCIAS.md                  # GET/POST/PUT/DELETE, errores y loading, con capturas
├── SINCRONIZACION.md              # Información local y remota: persistencia, sincronización, offline, diagramas
├── docs/evidencias/               # 27 capturas, video .mp4 y el script que los genera
├── docs/sincronizacion/           # 18 capturas del modo offline y la sincronización + el script que las genera
├── MULTIMEDIA.md                  # Foto con cámara/galería y gráfica interactiva (evidencia en emulador)
├── ENDPOINTS.md                   # Documentación de los 14 endpoints (v2.0)
├── GEOLOCALIZACION.md             # Ubicación real, clima para los cuyos y manejo de permisos (v2.1)
├── docs/geolocalizacion/          # 8 capturas y video en el emulador + el script que los genera
├── SENSORES.md                    # Acelerómetro, giroscopio, orientación y vibración: modo traslado (v2.2)
├── docs/sensores/                 # 10 capturas, video, registro de vibraciones + el script que los genera
├── REGLAS_CONTEXTO.md             # Variables de contexto y reglas de decisión (v2.3)
├── AUDITORIA.md                   # Integración final y auditoría técnica (v3.0)
├── docs/auditoria/                # Pruebas de la API (40 casos), regresión en Android y resultados
├── docs/reglas/                   # Diagrama de reglas, capturas, videos por escenario, cómo ayudó la IA + script
├── docs/v2/                       # Demo de la v2.0 en el emulador: 13 capturas, video y scripts
├── docs/multimedia/               # Capturas (navegador y emulador Android), video .mp4 y scripts
├── api/                           # Backend PHP (API REST)
│   ├── .htaccess                  # Rutas REST (/cuyos/5 -> cuyos.php?id=5) y bloqueo de archivos internos
│   ├── config.php                 # Conexión PDO a MySQL
│   ├── helpers.php                # CORS, respuestas JSON, errores, validación de token
│   ├── login.php / logout.php     # Sesión
│   ├── cuyos.php                  # CRUD de cuyos (acepta client_id: reintentos sin duplicados)
│   ├── foods.php                  # Catálogo de alimentos
│   ├── evaluations.php            # Crear / listar / detalle / eliminar evaluaciones
│   ├── health.php                 # Estado del servicio y de la BD
│   ├── not_found.php              # 404 en JSON para rutas inexistentes
│   └── diet_evaluator.php         # Reglas de nutrición (cálculo del puntaje)
├── sql/cuyo_app.sql               # Esquema + datos iniciales
├── sql/migracion_v1.3.0.sql       # Agrega client_id a una base existente, sin borrar datos
├── sql/migracion_v1.4.0.sql       # Agrega la foto del cuyo (photo, photo_type)
├── BITACORA_IA.md                 # Bitácora de desarrollo asistido por IA
└── ionic-app/                     # Código fuente del frontend
    ├── ngsw-config.json           # Qué archivos guarda el Service Worker
    ├── capacitor.config.ts        # Configuración del APK
    ├── android/                   # Proyecto nativo de Android (Capacitor)
    └── src/app/
        ├── app-routing.module.ts  # Mapa completo de navegación
        ├── core/                  # Infraestructura: API, sesión, errores, offline
        │   ├── api.service.ts         # Cliente HTTP (Angular HttpClient) + caché local
        │   ├── api-endpoints.ts       # Todas las rutas de la API (ENDPOINTS)
        │   ├── auth.interceptor.ts    # Agrega el token Bearer
        │   ├── api-error.interceptor.ts # Timeout, errores -> ApiError, sesión expirada
        │   ├── api-error.ts           # Clase ApiError
        │   ├── loading.interceptor.ts # Cuenta las peticiones en curso (barra de carga)
        │   ├── loading.service.ts     # Barra de carga global + aviso "Eliminando..."
        │   ├── sync.service.ts        # Cola de cambios offline, subida y descarga (sincronización)
        │   ├── connectivity.service.ts # Online/offline: eventos del navegador + latido GET /health
        │   ├── storage.service.ts     # Persistencia local (localStorage)
        │   ├── session.service.ts
        │   ├── notify.service.ts      # Toasts
        │   ├── global-error-handler.ts
        │   └── auth.guard.ts
        ├── interfaces/            # TODAS las interfaces y tipos de datos
        │   ├── index.ts               # Exporta todo: import { Cuyo } from '../interfaces'
        │   ├── user.interface.ts      # User, LoginRequest
        │   ├── cuyo.interface.ts      # Cuyo, CuyoForm, CuyoSex
        │   ├── food.interface.ts      # Food, FoodCategory, FoodSection
        │   ├── evaluation.interface.ts# EvaluationSummary, EvaluationDetail, EvaluationRequest...
        │   ├── sync.interface.ts      # PendingOperation (cola de sincronización), OfflineReason
        │   └── api.interface.ts       # Modelo JSON: ApiResponse<T>, LoginResponse, CuyoResponse...
        ├── services/              # auth, cuyo, diet, photo (cámara/galería), location y weather (geolocalización y clima), motion (sensores de movimiento), context (variables y reglas de contexto)
        ├── shared/                # Reutilizables: resultado, gráfica de puntaje, indicador y franja online/offline, pipe de edad, niveles de salud
        └── pages/                 # login, tabs, cuyos, cuyo-form, cuyo-detail,
                                   # evaluate, history, evaluation-detail, location (Entorno),
                                   # trip (Traslado: sensores), profile, context (Contexto y reglas)
```

---

## Navegación

```
/login
/tabs                              (requiere sesión: authGuard)
  ├─ /cuyos                        Mis cuyos (lista)          ← READ
  │    ├─ /nuevo                   Formulario                 ← CREATE
  │    ├─ /:id                     Detalle + historial        ← READ / DELETE
  │    └─ /:id/editar              Formulario                 ← UPDATE
  ├─ /evaluar                      Formulario "carrito" (?cuyo=ID lo preselecciona)
  ├─ /historial                    Evaluaciones guardadas + pendientes offline
  │    └─ /:id                     Detalle de una evaluación
  ├─ /entorno                      Geolocalización y clima para los cuyos (v2.1)
  ├─ /traslado                     Sensores de movimiento: sacudidas e inclinación del viaje (v2.2)
  └─ /perfil                       Usuario, conexión, sincronizar, servidor, cerrar sesión
       └─ /contexto                Variables de contexto y reglas de decisión (v2.3)
```

Las páginas se cargan bajo demanda (*lazy loading*). Además, `guestGuard` evita volver al login si ya hay una sesión abierta.

---

## Modelo de datos

```mermaid
erDiagram
    users ||--o{ user_tokens : "inicia sesión"
    users ||--o{ cuyos : "registra"
    cuyos ||--o{ evaluations : "tiene"
    evaluations ||--|{ evaluation_items : "contiene"
    foods ||--o{ evaluation_items : "aparece en"

    users { int id PK
            varchar name
            varchar email UK
            varchar password "hash bcrypt" }
    user_tokens { int id PK
                  int user_id FK
                  char token UK
                  datetime expires_at }
    cuyos { int id PK
            int user_id FK
            varchar name
            enum sex "macho | hembra"
            tinyint age_months
            smallint weight_g }
    foods { int id PK
            varchar name
            varchar emoji
            enum category
            varchar portion_size
            decimal vitamin_c_mg }
    evaluations { int id PK
                  int cuyo_id FK
                  tinyint score "0-100"
                  varchar level
                  timestamp created_at }
    evaluation_items { int id PK
                       int evaluation_id FK
                       int food_id FK
                       tinyint quantity }
```

Las llaves foráneas usan `ON DELETE CASCADE`: al eliminar un cuyo, también se eliminan sus evaluaciones y los alimentos de cada una.

---

## API REST

Todas las rutas, excepto `health` y `auth/login`, requieren el header `Authorization: Bearer <token>`.
Las respuestas siempre son JSON: `{ "success": true, ... }` o `{ "success": false, "message": "..." }`.
Las URLs antiguas (`cuyos.php?id=1`) siguen funcionando. Detalle completo y ejemplos JSON: [`ARQUITECTURA.md`](ARQUITECTURA.md).

| Método | Ruta                               | Descripción                                   |
|--------|------------------------------------|-----------------------------------------------|
| GET    | `/api/health`                      | Estado del servicio y de la BD (sin token)    |
| POST   | `/api/auth/login`                  | Inicia sesión, devuelve token (7 días)        |
| POST   | `/api/auth/logout`                 | Invalida el token                             |
| GET    | `/api/foods`                       | Catálogo de alimentos                         |
| GET    | `/api/cuyos`                       | Lista de cuyos (con su último puntaje)        |
| GET    | `/api/cuyos/1`                     | Un cuyo                                       |
| POST   | `/api/cuyos`                       | Crea `{ name, sex, age_months, weight_g }`    |
| PUT    | `/api/cuyos/1`                     | Actualiza                                     |
| DELETE | `/api/cuyos/1`                     | Elimina (y sus evaluaciones)                  |
| GET    | `/api/cuyos/1/evaluations`         | Historial de un cuyo                          |
| GET    | `/api/evaluations`                 | Historial del usuario                         |
| GET    | `/api/evaluations/7`               | Detalle: alimentos + recomendaciones          |
| POST   | `/api/evaluations`                 | Evalúa y guarda `{ cuyo_id, items: [{ food_id, quantity }] }` |
| DELETE | `/api/evaluations/7`               | Elimina una evaluación                        |

Códigos de respuesta: `200/201` éxito · `400` datos inválidos · `401` sesión inválida · `403` usuario inactivo o archivo interno · `404` no existe (o es de otro usuario) · `405` método no permitido · `500` error del servidor.

---

## Manejo de errores

**Backend**
- Validación de cada campo, con mensajes claros. Por ejemplo: *"El peso debe estar entre 50 y 3000 gramos"*.
- Cada usuario solo puede ver o modificar **sus propios** cuyos; si intenta acceder a uno ajeno, recibe `404`.
- `set_exception_handler` atrapa cualquier error no previsto y responde `500` en JSON, sin exponer detalles internos.
- Las evaluaciones se guardan en una **transacción**: se guarda todo o nada.

**Frontend**
- El interceptor `apiErrorInterceptor` convierte cualquier fallo en un `ApiError` de un tipo concreto: `network`, `unauthorized`, `validation`, `not_found` o `server`.
- Sesión expirada (`401`): se cierra la sesión local y la app vuelve al login automáticamente.
- Formularios reactivos con validaciones (las mismas reglas que el backend) y mensajes bajo cada campo.
- Confirmación antes de eliminar.
- `GlobalErrorHandler`: si algún error no se maneja, se registra y se muestra un aviso al usuario en lugar de dejar la app congelada.

---

## Operación offline

Detalle completo, reglas y diagramas: **[`SINCRONIZACION.md`](SINCRONIZACION.md)**.

| Situación sin conexión          | Comportamiento                                                                                  |
|---------------------------------|-------------------------------------------------------------------------------------------------|
| Se pierde la conexión           | Barra superior **gris**, indicador "Sin conexión" y franja "Sin internet" o "Servidor no disponible" |
| Abrir la app o recargarla       | El **Service Worker** sirve la app; los datos y la cola siguen en `localStorage`                |
| Ver cuyos, alimentos, historial | Se muestra la **última copia guardada** (`ApiService.getCached`) con la fecha de la última sincronización |
| Crear, editar o eliminar cuyos; evaluar o eliminar evaluaciones | Se guarda en la **cola local** (`SyncService`) y se muestra al instante con la insignia "Sin sincronizar" |
| Volver a tener conexión         | El latido (`GET /health` cada 10 s) lo detecta. La cola se **sube en orden** y luego se **descarga** la información actualizada |
| Se pierde la respuesta del servidor | Se reintenta con el mismo `client_id`: el servidor no duplica el registro                   |

**Cómo demostrarlo:**
1. Abre la app con sesión iniciada (los datos se descargan solos al iniciar sesión).
2. En Chrome/Edge, abre DevTools (F12) → pestaña **Network** → elige **Offline**. También puedes detener Apache.
3. Registra un cuyo, edita otro y evalúa una dieta: quedarán como "Sin sincronizar" y aparecen en **Perfil**.
4. Vuelve a poner **Online**. Verás "Sincronizando", luego "Conexión restablecida" y el aviso "Se sincronizaron…".

---

## Reglas de evaluación (`api/diet_evaluator.php`)

Se parte de **100 puntos** y se resta por cada regla que no se cumple:

| Regla                                   | Penalización |
|-----------------------------------------|--------------|
| Sin heno (debe ser el 80 % de la dieta) | −35          |
| Sin agua                                | −20          |
| Verduras fuera de 3–6 porciones         | −15 / −10    |
| Vitamina C menor a 10 mg                | −15          |
| Pellets: ninguno / más de 2             | −5 / −10     |
| Más de 2 porciones de fruta             | −10          |
| Cada alimento prohibido                 | −25          |

Nivel: **≥ 85** excelente · **≥ 60** buena · **≥ 35** regular · **< 35** peligro.

---

## Desarrollo

Requiere **Node.js 22.22.3+ o 24.15+**, que es lo que exige Angular 22.

```bash
cd ionic-app
npm install
npm start -- --port 8100   # desarrollo con recarga automática (usa la API de XAMPP)
npm test                   # pruebas unitarias (Vitest)
npm run build              # recompila y reemplaza la carpeta app/ (versión XAMPP)
```

Si tu Node es más antiguo, puedes anteponer `npx -p node@24` a cualquier comando de Angular. Por ejemplo:
`npx -p node@24 node node_modules/@angular/cli/bin/ng.js build`.

Cada vez que cambies el código, ejecuta `npm run build` y haz commit también de la carpeta `app/`.

### Pruebas automatizadas
- **Unitarias (Vitest, 48 pruebas):** `ApiService` + interceptores (token, errores, sin conexión, 401, caché, barra de carga, peticiones silenciosas), `AgePipe`, `StorageService`, `ConnectivityService` (pérdida y recuperación, motivo, latido), `SyncService` (cola, compactación, ids temporales, `client_id`, subida, descarga, rechazos, reconexión, migración, foto), `PhotoService`, la gráfica (`buildScoreChart` + interacción) y `AppComponent`.
- **Multimedia (Playwright):** `docs/multimedia/generar-evidencias-web.mjs` (navegador con cámara simulada, 3 tamaños de pantalla) y `docs/multimedia/generar-evidencias-android.mjs` (APK en el emulador, capturas y video). Ver [`MULTIMEDIA.md`](MULTIMEDIA.md).
- **Capturas y video automáticos (Playwright):** `docs/evidencias/generar-evidencias.mjs`, ver [`EVIDENCIAS.md`](EVIDENCIAS.md).
- **Recorrido offline/sincronización (Playwright):** `docs/sincronizacion/generar-evidencias-sync.mjs`. Hace 18 pasos y al final verifica los datos contra la API. Ver [`SINCRONIZACION.md`](SINCRONIZACION.md).
- **De punta a punta (manual con Playwright):** login, CRUD completo, evaluación, historial, modo offline con recarga, sincronización y logout. Los resultados están en la bitácora.

---

## Generar el APK (Android)

Requiere **Android Studio** (que incluye el SDK y Java). El proyecto nativo ya está en `ionic-app/android/`.

```bash
cd ionic-app
npm install
npm run build:mobile           # compila con base "/" y copia a android/
npx cap open android           # abre Android Studio -> Build > Build APK(s)
# o sin abrir Android Studio:  cd android && ./gradlew assembleDebug
```

- El APK pide los permisos `INTERNET`, `ACCESS_NETWORK_STATE` (para saber al instante si el celular perdió la red) y `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION` (pestaña **Entorno**; se piden al usarla, no al instalar). El plugin de vibración agrega `VIBRATE`, que no muestra diálogo; los sensores de movimiento (pestaña **Traslado**) no necesitan permiso. La batería (reglas de contexto) tampoco.
- El celular y la PC con XAMPP deben estar en la **misma red WiFi**. En el emulador de Android Studio, la PC es `10.0.2.2`.
- La URL del servidor se configura en el **login → "Servidor: …"** (antes de iniciar sesión) o en **Perfil → Servidor**. Ejemplo: `http://192.168.1.50/proyecto/api`. Con **Probar conexión** se comprueba antes de guardarla. Para saber la IP de tu PC, ejecuta `ipconfig`.
- Si Windows bloquea la conexión, permite Apache en el Firewall (redes privadas).

---

## Autor

Angel Arzu Herrera Sierra. Desarrollo asistido por IA (Claude Code); ver [`BITACORA_IA.md`](BITACORA_IA.md).
