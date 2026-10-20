# 🔄 Información local y remota: persistencia, sincronización y modo offline (v1.3.0)

Integra la **Unidad I** (app Ionic con persistencia local) y la **Unidad II** (cliente conectado a una API REST): la app guarda una copia de la información en el dispositivo, sigue funcionando **sin internet** (también para crear, editar y eliminar), y al recuperar la conexión **sincroniza sola** sus cambios con el servidor.

| Requisito | Dónde está en el código | Evidencia |
|---|---|---|
| **Persistencia local** | `core/storage.service.ts` (localStorage), caché de `ApiService.getCached()` y cola `SyncService.queue` | [§1](#1-persistencia-local) · capturas 04, 10, 12 |
| **Consulta remota** | `core/api.service.ts` (HttpClient → API PHP → MySQL); descarga completa en `SyncService.pull()` | [§2](#2-consulta-remota) · capturas 01, 02 |
| **Sincronización de información** | `core/sync.service.ts`: `run()`, `push()`, `pull()`, ids temporales y `client_id` | [§3](#3-sincronización-de-información) · capturas 13–18 |
| **Manejo de pérdida de Internet** | `core/connectivity.service.ts` + `api-error.interceptor.ts`; escrituras a la cola | [§4](#4-manejo-de-pérdida-de-internet) · capturas 03–11 |
| **Recuperación de conexión** | Latido `GET /health` cada 10 s + evento `online` → `changes$` → `SyncService.sync()` | [§5](#5-recuperación-de-conexión) · capturas 13, 14 |
| **Identificación visual offline/online** | `shared/connection-status.component.ts`, `shared/offline-banner.component.ts`, barra gris (`global.scss`), insignias "Sin sincronizar" | [§6](#6-identificación-visual-del-estado-offlineonline) · todas |
| **Diagrama del proceso de sincronización** | Este documento | [§7](#7-diagrama-del-proceso-de-sincronización) |

---

## 1. Persistencia local

Todo lo que la app necesita para funcionar sin servidor se guarda en el dispositivo con `StorageService` (JSON en `localStorage`). Sobrevive a cerrar y volver a abrir la app ([captura 12](docs/sincronizacion/capturas/12-reabrir-app-sin-servidor.png)).

| Clave en `localStorage` | Contenido | La escribe |
|---|---|---|
| `token`, `user` | Sesión iniciada | `SessionService` |
| `apiUrl` | URL del servidor (Perfil → Servidor) | `ApiService` |
| `cache:/cuyos`, `cache:/cuyos/{id}`, `cache:/cuyos/{id}/evaluations`, `cache:/evaluations`, `cache:/evaluations/{id}`, `cache:/foods` | Última respuesta de cada consulta `GET` | `ApiService.getCached()` y `SyncService.pull()` |
| `syncQueue` | **Cola de cambios hechos sin conexión**, en orden | `SyncService` |
| `syncIdMap` | Id temporal → id real de los cuyos creados offline | `SyncService` |
| `lastSyncAt` | Fecha de la última descarga completa del servidor | `SyncService` |

Cada cambio pendiente es un objeto `PendingOperation` ([`interfaces/sync.interface.ts`](ionic-app/src/app/interfaces/sync.interface.ts)):

```json
{ "type": "cuyo:create", "temp_id": -1792514277389,
  "data": { "name": "Copito", "sex": "macho", "age_months": 3, "weight_g": 450 },
  "label": "Copito", "local_id": "aa7e397b-393b-407d-8137-f859bf86751b", "created_at": "2026-10-20T16:37:41.120Z" }
```

Tipos: `cuyo:create`, `cuyo:update`, `cuyo:delete`, `evaluation:create`, `evaluation:delete`.

| Lectura sin conexión desde la copia local | La cola guardada en el dispositivo | Se cierra y se abre la app: todo sigue ahí |
|:--:|:--:|:--:|
| ![Lectura offline](docs/sincronizacion/capturas/04-lectura-offline.png) | ![Cola](docs/sincronizacion/capturas/10-perfil-cola-offline.png) | ![Reabrir](docs/sincronizacion/capturas/12-reabrir-app-sin-servidor.png) |

## 2. Consulta remota

La información "oficial" vive en **MySQL** y se consulta con la API REST (`HttpClient` + interceptores, ver [`ARQUITECTURA.md`](ARQUITECTURA.md)). La estrategia de lectura es **red primero, caché como respaldo**:

```ts
// core/api.service.ts
async getCached<T>(path: string): Promise<T> {
  const cached = this.storage.get<T>(CACHE_PREFIX + path);
  if (cached !== null && !this.connectivity.isOnline()) {
    return cached;                       // sin conexión: directo a la copia local, sin esperar
  }
  try {
    const data = await this.get<T>(path); // en línea: consulta remota...
    this.setCache(path, data);            // ...y se actualiza la copia local
    return data;
  } catch (error) {
    if (isNetworkError(error) && cached !== null) return cached; // la red falló a mitad
    throw error;
  }
}
```

Además, al **iniciar sesión**, al **abrir la app**, al **reconectar** y con **"Sincronizar ahora"**, `SyncService.pull()` descarga de una vez `GET /cuyos`, `GET /evaluations` y `GET /foods`, y guarda también la ficha y el historial de **cada** cuyo. Así se puede abrir cualquier pantalla sin conexión.

| En línea: datos de la API | "Sincronizar ahora" y fecha de la última sincronización |
|:--:|:--:|
| ![Online](docs/sincronizacion/capturas/01-online-consulta-remota.png) | ![Perfil online](docs/sincronizacion/capturas/02-online-perfil.png) |

## 3. Sincronización de información

Patrón **outbox** (cola de salida): toda escritura pasa por `SyncService.run()`.

```ts
// core/sync.service.ts
async run<T>(operation: NewOperation): Promise<T | null> {
  const op = this.resolveIds({ ...operation, local_id: newLocalId(), created_at: new Date().toISOString() });

  // Si ya hay cambios en cola, este también se encola: así se respeta el orden
  if (this.connectivity.isOnline() && this.queue().length === 0) {
    try {
      return await this.send<T>(op);          // en línea: directo al servidor
    } catch (error) {
      if (!isNetworkError(error)) throw error; // 400/404: se informa al usuario, no se encola
    }
  }
  this.enqueue(op);                           // sin conexión: a la cola local
  if (this.connectivity.isOnline()) void this.sync();
  return null;                                // null = "guardado en el dispositivo"
}
```

La sincronización tiene **dos fases**:

1. **Subida (`push`)**: envía la cola **en orden**, de una operación a la vez.
2. **Descarga (`pull`)**: trae la información actualizada del servidor (que pudo cambiar desde otro dispositivo) y la guarda en la caché.

### Reglas

| Situación | Qué hace la app |
|---|---|
| Cuyo creado sin conexión | Recibe un **id temporal negativo** (nunca choca con los ids de MySQL). Cuando el servidor responde con el id real, se reemplaza en las operaciones siguientes de la cola (ej. su evaluación) y la pantalla abierta cambia a la URL nueva |
| Se pierde la respuesta del servidor (él sí guardó) | Cada creación viaja con un `client_id` (UUID). Al reintentar, el servidor encuentra ese `client_id` y responde **200 con el registro existente**, sin duplicarlo ([capturas 17–18](#evidencias)) |
| Crear y luego editar un cuyo, todo offline | Se compacta: queda **una sola** creación con los datos finales |
| Crear y luego eliminar un cuyo, todo offline | Se borran todas sus operaciones: **no se envía nada** |
| Editar varias veces el mismo cuyo | Solo se guarda la **última** edición |
| Eliminar un cuyo con cambios pendientes | Se descartan sus ediciones y evaluaciones pendientes |
| El servidor responde **404 al eliminar** | Ya estaba eliminado: cuenta como sincronizado |
| El servidor **rechaza** un cambio (400, o 404 al editar porque otro dispositivo lo eliminó) | Se descarta y se avisa con un mensaje que dice qué cambio falló y por qué |
| Conflicto de edición (otro dispositivo editó el mismo cuyo) | **Gana la última escritura**: el `PUT` envía el cuyo completo |
| Sesión expirada (401) a mitad de la subida | Se pausa sin perder nada. Se reanuda al volver a iniciar sesión |
| Cerrar sesión con cambios pendientes | Se pide confirmación ("se perderán N cambios") y se limpia todo lo local |

### Cambios en el backend (idempotencia)

- `POST /api/cuyos` y `POST /api/evaluations` aceptan un campo opcional `client_id`. Si ya existe para ese usuario, responden `200` con el registro existente en lugar de `201`.
- Nuevas columnas `cuyos.client_id` (única por usuario) y `evaluations.client_id` (única). Están en [`sql/cuyo_app.sql`](sql/cuyo_app.sql). Para actualizar una base existente **sin borrar datos**, usa [`sql/migracion_v1.3.0.sql`](sql/migracion_v1.3.0.sql).
- Las peticiones sin `client_id` funcionan igual que antes.

## 4. Manejo de pérdida de Internet

La pérdida de conexión se detecta por dos vías y se distinguen **dos motivos**:

| Cómo se detecta | Motivo que muestra la app |
|---|---|
| El navegador dispara el evento `offline` (`navigator.onLine = false`) | **"Sin internet"** |
| Una petición no obtiene respuesta: error de red, timeout de 8 s o `502/503/504` del Service Worker. Lo detecta `api-error.interceptor.ts` | **"Servidor no disponible"** (el dispositivo tiene internet, pero Apache/XAMPP no responde) |

Mientras no hay conexión:

- **Lecturas:** desde la copia local, al instante.
- **Escrituras** (crear, editar y eliminar cuyos; evaluar y eliminar evaluaciones): van a la cola y la app las muestra **como si ya estuvieran hechas**, marcadas "Sin sincronizar". Antes de la v1.3 el CRUD de cuyos requería conexión.
- Si la conexión **se cae a mitad de una petición**, la operación se encola con el **mismo** `client_id` (ver §3).
- La app avisa: "📴 Sin conexión. Tus cambios se guardarán en el dispositivo".

## 5. Recuperación de conexión

```ts
// core/connectivity.service.ts
window.addEventListener('offline', () => this.markOffline('sin-internet'));
window.addEventListener('online', () => this.check());       // el navegador dice que volvió: se verifica
setInterval(() => { if (!this.isOnline()) this.check(); }, HEARTBEAT_MS); // latido cada 10 s

async check() {   // GET /health sin barra de carga; el interceptor marca online/offline
  await this.injector.get(ApiService).checkHealth(undefined, { silent: true });
}
```

- El evento `online` del navegador **no basta**: indica que hay red, no que el servidor responda. Por eso siempre se confirma con `GET /health`.
- El latido también detecta que **el servidor volvió** cuando el dispositivo nunca perdió internet (ej. se reinició XAMPP).
- Al pasar a "en línea", `ConnectivityService.changes$` emite `true` y `SyncService` ejecuta `sync({ refresh: true })`: sube la cola, descarga la información y las páginas abiertas se recargan (`synced$`).
- También se sincroniza: al abrir la app, al iniciar sesión, cada 30 s si quedan pendientes, al deslizar hacia abajo en Historial y con "Sincronizar ahora".

## 6. Identificación visual del estado offline/online

| Elemento | En línea | Sin conexión | Sincronizando |
|---|---|---|---|
| **Indicador en la barra superior** (todas las páginas; al tocarlo abre Perfil) | ● verde "En línea" | ● ámbar "Sin conexión" + número de pendientes | ● azul parpadeante "Sincronizando" |
| **Color de la barra superior** | Verde | **Gris** | Verde |
| **Franja bajo la barra** | Verde 4 s: "Conexión restablecida · información actualizada" | Naranja: "Sin internet" o "Servidor no disponible" · fecha de los datos guardados · N cambios por sincronizar | Azul: "Sincronizando · N cambios pendientes" |
| **Elementos con cambios locales** | — | Insignia "Sin sincronizar" en el cuyo; "Pendiente" en Historial y Perfil | — |
| **Pestañas** | — | Contador en Historial (evaluaciones) y en Perfil (todos los cambios) | — |
| **Toasts** | "🔌 Conexión restablecida" / "☁️ Se sincronizaron N cambios" | "📴 Sin conexión…" / "💾 Guardado en el dispositivo…" | — |
| **Perfil → Conexión y sincronización** | Estado, última sincronización, cola detallada (se puede descartar un cambio) y "Sincronizar ahora" | | |

| En línea | Sin internet | Servidor no disponible | Sincronizando | Conexión restablecida |
|:--:|:--:|:--:|:--:|:--:|
| ![](docs/sincronizacion/capturas/01-online-consulta-remota.png) | ![](docs/sincronizacion/capturas/03-perdida-de-internet.png) | ![](docs/sincronizacion/capturas/11-servidor-no-disponible.png) | ![](docs/sincronizacion/capturas/13-sincronizando.png) | ![](docs/sincronizacion/capturas/14-conexion-restablecida.png) |

---

## 7. Diagrama del proceso de sincronización

### 7.1 Proceso completo

```mermaid
flowchart TD
    A([El usuario guarda un cambio]) --> B{"¿En línea y<br/>cola vacía?"}
    B -- Sí --> C["Enviar a la API REST<br/>(con client_id)"]
    C --> D{"¿Respuesta?"}
    D -- "2xx" --> E[Mostrar resultado del servidor]
    D -- "400 / 404" --> F[Mostrar el error al usuario]
    D -- "Sin respuesta" --> G
    B -- No --> G["Guardar en la cola local<br/>(localStorage · syncQueue)<br/>compactando cambios"]
    G --> H["Mostrar como hecho<br/>con insignia 'Sin sincronizar'"]

    subgraph DET [Detección de la conexión]
        I["Evento 'offline' o<br/>petición sin respuesta"] --> J[(Estado: SIN CONEXIÓN)]
        J --> K["Latido GET /health cada 10 s<br/>o evento 'online'"]
        K --> L{"¿Responde<br/>el servidor?"}
        L -- No --> J
        L -- Sí --> M[(Estado: EN LÍNEA)]
    end

    H -. espera .-> J
    M --> N

    subgraph SYNC [Sincronización]
        N["1 · SUBIDA: tomar la primera<br/>operación de la cola"] --> O["Enviar con su client_id"]
        O --> P{"Resultado"}
        P -- "2xx" --> Q["¿Era un cuyo creado offline?<br/>cambiar id temporal por el real<br/>en el resto de la cola"]
        Q --> R[Quitarla de la cola]
        P -- "404 al eliminar" --> R
        P -- "400 / 404" --> S["Descartarla y avisar<br/>qué cambio falló"]
        S --> R
        P -- "Sin respuesta o 401" --> T["Detener: se reintenta<br/>en la próxima sincronización"]
        T -.-> J
        R --> U{"¿Quedan<br/>operaciones?"}
        U -- Sí --> N
        U -- No --> V["2 · DESCARGA: GET /cuyos,<br/>/evaluations y /foods"]
        V --> W["Guardar en la caché local<br/>+ fecha de última sincronización"]
        W --> X["Recargar las páginas abiertas<br/>y mostrar 'Conexión restablecida'"]
    end
```

### 7.2 Ejemplo: un cuyo creado sin conexión y evaluado antes de sincronizar

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant App as App Ionic<br/>(páginas + servicios)
    participant Q as Cola local<br/>(localStorage)
    participant C as ConnectivityService
    participant API as API REST (PHP)
    participant DB as MySQL

    Note over App,C: Se pierde internet → barra gris, franja naranja
    U->>App: Registrar "Copito"
    App->>Q: cuyo:create (temp_id = -179…, client_id = aa7e…)
    App-->>U: "Guardado en el dispositivo" · Copito "Sin sincronizar"
    U->>App: Evaluar la dieta de Copito
    App->>Q: evaluation:create (cuyo_id = -179…)
    loop Latido cada 10 s
        C->>API: GET /health
        API--xC: sin respuesta
    end
    C->>API: GET /health
    API-->>C: 200 OK
    C->>App: changes$ = true (en línea)
    Note over App: Franja azul "Sincronizando"
    App->>API: POST /cuyos {Copito, client_id: aa7e…}
    API->>DB: INSERT cuyos
    API-->>App: 201 {cuyo: {id: 3}}
    App->>Q: -179… → 3 en las operaciones siguientes
    App->>API: POST /evaluations {cuyo_id: 3, items, client_id}
    API->>DB: INSERT evaluations + items (transacción)
    API-->>App: 201 {evaluation: {score: 95}}
    App->>API: GET /cuyos, /evaluations, /foods
    API-->>App: 200 (datos actualizados)
    App->>Q: cola vacía · caché actualizada · lastSyncAt
    App-->>U: Franja verde "Conexión restablecida" · "Se sincronizaron 2 cambios"
```

### 7.3 Estados de la conexión (lo que ve el usuario)

```mermaid
stateDiagram-v2
    state "En línea · ● verde, barra verde" as EnLinea
    state "Sin internet · ● ámbar, barra gris" as SinInternet
    state "Servidor no disponible · ● ámbar, barra gris" as ServidorNoDisponible
    state "Sincronizando · ● azul, franja azul" as Sincronizando

    [*] --> EnLinea: navigator.onLine
    [*] --> SinInternet: navigator.offline
    EnLinea --> SinInternet: evento "offline"
    EnLinea --> ServidorNoDisponible: petición sin respuesta / timeout
    SinInternet --> ServidorNoDisponible: evento "online" pero /health falla
    SinInternet --> EnLinea: /health responde
    ServidorNoDisponible --> EnLinea: el latido /health responde
    EnLinea --> Sincronizando: hay cambios en cola
    Sincronizando --> EnLinea: cola vacía + descarga lista ("Conexión restablecida")
    Sincronizando --> ServidorNoDisponible: se cae a mitad (la cola se conserva)
```

### 7.4 Dónde vive cada pieza

```mermaid
flowchart TB
    subgraph Dispositivo ["📱 Dispositivo (Ionic + Angular)"]
        P[Páginas] --> S["CuyoService · DietService"]
        S -->|lecturas| A["ApiService<br/>getCached()"]
        S -->|escrituras| Y["SyncService<br/>run() · push() · pull()"]
        Y --> A
        CS["ConnectivityService<br/>latido /health"] --> Y
        A --> ST[(StorageService<br/>localStorage)]
        Y --> ST
        A --> H["HttpClient + interceptores<br/>(token, errores, carga)"]
        H -. online / offline .-> CS
    end
    H <-->|JSON por HTTP| API["API REST PHP<br/>(client_id = idempotencia)"]
    API <--> DB[(MySQL)]
```

---

## Evidencias

Las capturas se generaron **automáticamente** con [`docs/sincronizacion/generar-evidencias-sync.mjs`](docs/sincronizacion/generar-evidencias-sync.mjs) (Playwright + Microsoft Edge), contra la app compilada, la API PHP y MySQL reales.

- El **panel oscuro inferior** lo dibuja el script, **no es parte de la app**. Muestra la red simulada, la cola guardada en `localStorage` y las peticiones a la API.
- La red se simula así: *sin internet* = modo Offline de Chromium (igual que DevTools → Network → Offline); *servidor apagado* = la API rechaza conexiones; *respuesta perdida* = el servidor recibe el `POST` y lo guarda, pero la respuesta no llega a la app.
- En el paso de recuperación se agrega un retraso de 1.2 s por petición para que se alcance a ver el estado "Sincronizando".

| # | Captura | Qué demuestra |
|---|---|---|
| 01 | [online-consulta-remota](docs/sincronizacion/capturas/01-online-consulta-remota.png) | En línea: datos de `GET /cuyos`; indicador verde |
| 02 | [online-perfil](docs/sincronizacion/capturas/02-online-perfil.png) | "Sincronizar ahora", fecha de la última sincronización, 0 pendientes |
| 03 | [perdida-de-internet](docs/sincronizacion/capturas/03-perdida-de-internet.png) | Pérdida de internet: barra gris, franja "Sin internet", toast |
| 04 | [lectura-offline](docs/sincronizacion/capturas/04-lectura-offline.png) | Ficha e historial leídos de la copia local |
| 05 | [editar-offline](docs/sincronizacion/capturas/05-editar-offline.png) | Editar sin conexión → "Guardado en el dispositivo" |
| 06 | [crear-offline](docs/sincronizacion/capturas/06-crear-offline.png) | Registrar un cuyo sin conexión (id temporal negativo) |
| 07 | [evaluar-offline](docs/sincronizacion/capturas/07-evaluar-offline.png) | Evaluar la dieta del cuyo que aún no existe en el servidor |
| 08 | [historial-offline](docs/sincronizacion/capturas/08-historial-offline.png) | Eliminar una evaluación sin conexión; pendiente visible |
| 09 | [lista-offline-pendientes](docs/sincronizacion/capturas/09-lista-offline-pendientes.png) | Lista con insignias "Sin sincronizar" y contadores |
| 10 | [perfil-cola-offline](docs/sincronizacion/capturas/10-perfil-cola-offline.png) | La cola de 4 cambios en orden de envío |
| 11 | [servidor-no-disponible](docs/sincronizacion/capturas/11-servidor-no-disponible.png) | Vuelve internet pero no el servidor: el latido lo detecta |
| 12 | [reabrir-app-sin-servidor](docs/sincronizacion/capturas/12-reabrir-app-sin-servidor.png) | Persistencia: tras recargar, sesión, datos y cola intactos |
| 13 | [sincronizando](docs/sincronizacion/capturas/13-sincronizando.png) | Recuperación: franja azul, se sube la cola en orden |
| 14 | [conexion-restablecida](docs/sincronizacion/capturas/14-conexion-restablecida.png) | "Se sincronizaron 4 cambios" · franja verde · 0 pendientes |
| 15 | [lista-sincronizada](docs/sincronizacion/capturas/15-lista-sincronizada.png) | Copito ya con id real; sin insignias |
| 16 | [historial-sincronizado](docs/sincronizacion/capturas/16-historial-sincronizado.png) | El servidor calculó y guardó la evaluación de Copito |
| 17 | [respuesta-perdida](docs/sincronizacion/capturas/17-respuesta-perdida.png) | Se pierde la respuesta del `POST`: se encola con el mismo `client_id` |
| 18 | [reintento-sin-duplicados](docs/sincronizacion/capturas/18-reintento-sin-duplicados.png) | El reintento responde **200** (no 201): un solo "Nube" |

Para repetirlo con XAMPP encendido (el script deja datos de prueba: Copito y Nube):

```bash
npm i playwright-core
node docs/sincronizacion/generar-evidencias-sync.mjs docs/sincronizacion
```

### Cómo demostrarlo a mano

1. Inicia sesión y espera a ver la fecha en **Perfil → Última sincronización**.
2. En Chrome/Edge abre DevTools (F12) → **Network** → **Offline**. La barra se pone gris y aparece "Sin internet".
3. Registra un cuyo, edita otro y evalúa una dieta. Todo queda marcado "Sin sincronizar" y aparece en **Perfil**.
4. Recarga la página (F5): sigue todo ahí.
5. Vuelve a **Online**. En unos segundos verás "Sincronizando" y luego "Conexión restablecida". Revisa en phpMyAdmin que los registros llegaron **una sola vez**.
6. Variante "servidor caído": con internet, detén **Apache** en XAMPP. La franja dirá "Servidor no disponible". Al encenderlo, el latido lo detecta solo.

---

## Verificación

| Prueba | Resultado |
|---|---|
| Pruebas unitarias (Vitest) | 6 archivos, **36 pruebas aprobadas**. Nuevas: `SyncService` (escrituras online/offline, mismo `client_id` al caerse la red, compactación, ids temporales, subida en orden, descarga, rechazos, 404 al eliminar, sincronización automática al reconectar, migración de la cola v1.2), `ConnectivityService` (motivo sin internet / servidor, sin avisos repetidos, latido silencioso) y `ApiService` (caché primero sin conexión, peticiones silenciosas) |
| `ng lint` | Sin errores |
| `php -l` en `api/*.php` | Sin errores |
| Idempotencia con `curl` | Mismo `client_id` dos veces → `201` y luego `200` con el **mismo id**; `client_id` inválido → `400`; sin `client_id` → igual que antes |
| Recorrido automatizado (18 pasos) | Completo. Al final se verificó contra la API: Copito y Nube existen **una vez**, Pelusa quedó con 980 g, la evaluación de Copito existe, la de Pelusa se eliminó y la cola quedó vacía |

### Limitaciones conocidas

- `localStorage` tiene un límite de ~5 MB por sitio. Alcanza de sobra para los datos de un usuario de esta app.
- La descarga completa trae las **50** evaluaciones más recientes (el límite de `GET /evaluations`). El detalle de una evaluación se puede abrir sin conexión si se abrió antes en línea.
- Los conflictos se resuelven con "gana la última escritura". No hay fusión campo por campo.
