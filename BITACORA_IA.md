# Bitácora de desarrollo asistido por IA — Cuyo Saludable

| Campo            | Detalle                                                                 |
|------------------|-------------------------------------------------------------------------|
| Proyecto         | Cuyo Saludable v3.0.0 (Ionic + Angular, PHP, MySQL)                     |
| Estudiante       | Angel Arzu Herrera Sierra                                               |
| Herramienta de IA| **Claude Code** (modelo Claude Opus 5.5, de Anthropic), extensión de VS Code |
| Periodo          | 23/09/2026 – 25/11/2026                                                 |

## Metodología de trabajo

Cada sesión siguió el mismo ciclo:

1. **Petición:** el estudiante describe en lenguaje natural lo que necesita.
2. **Análisis:** la IA lee el código existente y revisa el entorno (versiones de Node, PHP, XAMPP, etc.) antes de cambiar nada.
3. **Implementación:** la IA escribe el código siguiendo las convenciones del proyecto.
4. **Verificación:** la IA prueba su propio trabajo antes de darlo por terminado:
   - `php -l` (sintaxis) y `curl` contra cada endpoint, incluidos los casos de error;
   - compilación de Angular (`ng build`) y pruebas unitarias (`ng test`);
   - prueba de punta a punta en el navegador con Playwright (Edge), con capturas de pantalla.
5. **Registro:** un commit en Git por etapa y una entrada en esta bitácora.

---

## Sesión 1 — 23/09/2026 · De "login + formulario" a evaluador de dietas

### Petición del estudiante
> *"Analiza este proyecto. Es un login donde al autenticarte, te manda a un formulario donde los datos ingresados se mandan a una BD. Quiero que basándote en la misma lógica (Login, formulario) modifiques el proyecto, para que sea el login, y al entrar te salga un formulario referente a cuánta comida le debes dar a un Cuyo para que sea saludable [...] como un 'carrito de compras' y al final con un botón 'evaluar' [...]. Haz que el frontend se vea amigable, limpio y equilibrado. El código hazlo LIMPIO, FÁCIL DE LEER Y ENTENDER Y CON BUENAS PRÁCTICAS, dado que lo proyectaré como examen [...]. También quiero levantes la página."*

### Qué hizo la IA
- Analizó el proyecto original: PHP con un login por token, y Ionic con Axios y guards.
- Diseñó el catálogo de alimentos en la BD (tabla `foods`) con categoría y vitamina C por porción.
- Separó las **reglas de nutrición** en un archivo propio (`diet_evaluator.php`), para que fueran fáciles de explicar.
- Creó la pantalla con tarjetas de alimentos y botones +/−, una barra de "carrito" y un modal con el resultado.
- Reorganizó el backend en `api/`, con funciones compartidas en `helpers.php`.
- Levantó MySQL y Apache de XAMPP y el servidor de desarrollo de Angular.

### Decisiones técnicas
| Decisión | Motivo |
|---|---|
| La evaluación se calcula en el **backend** | Una sola fuente de verdad; el cliente no puede alterar el puntaje |
| Uso de *signals* de Angular | La app no usa zone.js, así que la vista no se actualizaría sola tras un `await` |
| Validación del token en cada endpoint (`require_auth`) | El proyecto original guardaba el token, pero nunca lo validaba en el servidor |

### Problemas encontrados y cómo se resolvieron
| Problema | Solución |
|---|---|
| Node 22.14 instalado, pero Angular 22 exige 22.22.3 o superior | Usar un Node 24 portable con `npx -p node@24`, sin modificar el sistema |
| `SELECT ... portion` fallaba: `portion` es palabra reservada en MariaDB | Renombrar la columna a `portion_size` |
| El emoji del alimento muestra un pimiento verde, pero el nombre decía "Pimiento rojo" | Renombrarlo a "Pimiento" |

### Verificación
- `curl`: login correcto e incorrecto, petición sin token, validaciones y método no permitido (405).
- Playwright: login → carrito → evaluación → historial, en escritorio y en tamaño celular, sin errores en consola.

### Petición de seguimiento
> *"PS C:\...\proyecto> npm start -- --port 8100 → npm error ENOENT ... package.json"* (el estudiante pegó el error)

La IA explicó la causa: el comando se ejecutó en la carpeta raíz, no en `ionic-app/`. También advirtió que el Node instalado es incompatible y que el puerto ya estaba ocupado.

---

## Sesión 2 — 23/09/2026 · Despliegue solo con XAMPP

### Petición del estudiante
> *"Acóplalo a que se levante mediante XAMPP ya que lo levantaría desde XAMPP en mi laptop."*

### Qué hizo la IA
- Configuró el build de producción para que genere la app compilada en `proyecto/app/` con `baseHref: /proyecto/app/`.
- Hizo que la API se llame con una ruta relativa (`/proyecto/api`), porque Apache sirve app y API desde el mismo lugar.
- Agregó un `.htaccess` para que recargar rutas como `/app/tabs/...` no dé error 404, e `index.php` para redirigir `/proyecto` a la app.
- Resultado: en la laptop solo se necesita XAMPP, sin Node.

---

## Sesión 3 — 01/10/2026 · Versión 1.0 (requisitos de la entrega)

### Petición del estudiante
> *"Ahora harás esto. Entregarán una versión 1.0 de su aplicación con: Proyecto Ionic funcional. Navegación. Modelo de datos. CRUD. Persistencia. Manejo de errores. Operación offline básica. Repositorio Git. APK o ejecución demostrable. README.md. Bitácora de desarrollo asistido por IA."*

### Plan propuesto por la IA
| Requisito | Propuesta |
|---|---|
| CRUD | Nueva entidad **Cuyo** (mascota) con CRUD completo; las evaluaciones pertenecen a un cuyo |
| Navegación | 4 pestañas + páginas de detalle y formulario |
| Offline | Caché de lecturas + cola de evaluaciones que se sincroniza al reconectar |
| Git | Repositorio con commits por etapa y tag `v1.0.0` |

### Qué hizo la IA
1. **Respaldó la BD** antes de cambiar el esquema y **migró** las 2 evaluaciones que el estudiante ya había hecho, asignándolas al cuyo "Cui".
2. **Backend:** creó `cuyos.php` (CRUD completo con validación), amplió `evaluations.php` (filtro, detalle y eliminación), agregó `logout.php` y un manejador global de excepciones.
3. **Frontend:** reestructuró la app en `core/`, `models/`, `services/`, `shared/` y `pages/`, con 9 páginas *standalone*.
4. **Errores:** creó `ApiError` con tipos de error, manejo de la sesión expirada, `GlobalErrorHandler` y formularios reactivos con validaciones.
5. **Offline:** creó `ApiService.getCached`, la cola `SyncService`, `ConnectivityService`, el aviso offline y el Service Worker.
6. **Pruebas:** 11 pruebas unitarias con Vitest y una prueba de punta a punta con Playwright.
7. **Documentación:** README y esta bitácora.

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| En PHP, una `const` declarada después del `match` no existía al ejecutarse | Revisión del código | Mover la constante antes de su uso |
| **Sin red, el selector de cuyo no abría.** Ionic descarga cada componente (popover, alertas) la primera vez que se usa | Prueba de punta a punta en modo offline | **Service Worker** de Angular que guarda todos los archivos de la app, más los íconos incluidos en el bundle |
| **Con el Service Worker, la falta de red llegaba como un error 504**, no como "sin conexión", y la evaluación no entraba en la cola | Prueba de punta a punta en modo offline | Tratar 502/503/504 como "servidor inalcanzable" en `ApiService` |
| En el APK no sirve `/proyecto/api` (en el celular, "localhost" es el propio teléfono) | Análisis | Configuración de build `mobile` y URL del servidor editable desde **Perfil** |
| Errores *del test*, no de la app: Ionic mueve el `aria-label`, `'Agua'` también encontraba "Aguacate", y las pestañas recuerdan la última página abierta | Capturas de pantalla | Ajustar los selectores del test |

### Verificación final (resultado de la prueba de punta a punta)
```
[OK] login incorrecto -> toast: Credenciales inválidas
[OK] lista de cuyos: Coco, Cui, Pelusa
[OK] formulario inválido muestra 2 campos con error
[OK] CREATE ok -> toast: ¡Copito fue registrado!
[OK] UPDATE ok (form precargado con "Copito") -> Macho · 4 meses · 520 g
[OK] resultado: ¡Excelente! Tu cuyo está sano y feliz
[OK] detalle evaluación: comió 5 alimentos
[OK] service worker activo: true
[OK] offline banner visible: true
[OK] offline lista de cuyos (caché): 4 cuyos
[OK] evaluar offline -> toast: Sin conexión: la dieta de Pelusa se evaluará al reconectar
[OK] pendientes en historial: 1
[OK] recarga completa SIN conexión -> la app abre y conserva el pendiente
[OK] crear cuyo offline -> toast: Sin conexión con el servidor. Inténtalo cuando vuelvas a estar en línea.
[OK] tras reconectar, pendientes: 0 | Pelusa en guardadas: 1
[OK] DELETE ok -> toast: Cuyo eliminado
[OK] logout ok -> /proyecto/app/login
[OK] ruta protegida sin sesión -> /proyecto/app/login
errores de consola: []
```
Pruebas unitarias: **4 archivos, 11 pruebas, todas aprobadas**.

---

## Sesión 4 — 01/10/2026 · Interfaces en una sola carpeta

### Petición del estudiante
> *"Quiero que las interfaces las pongas en una carpeta juntas. Reestructura el proyecto para eso."*

### Qué hizo la IA
- Buscó **todas** las interfaces y tipos del frontend. Estaban repartidas en `models/`, `auth.service.ts` (`LoginResponse`), `evaluate.page.ts` (`Section`) y `api.service.ts` (`ApiErrorKind`).
- Las reunió en `src/app/interfaces/`, con un archivo por tema (`user`, `cuyo`, `food`, `evaluation`, `api`) y un `index.ts` que las exporta todas. Así, cualquier archivo las importa con `import { Cuyo } from '../interfaces'`.
- Renombró `Section` a `FoodSection`, que describe mejor lo que es.
- Movió la constante `HEALTH_LEVELS` a `shared/health-levels.ts`, porque es un dato y no una interfaz. Su forma quedó definida como la interfaz `HealthLevelInfo`.
- Usó `git mv` para conservar el historial de los archivos movidos.

### Verificación
- Búsqueda: no queda ninguna `interface` ni `type` fuera de `interfaces/`.
- Compilación correcta, 11/11 pruebas unitarias y prueba de punta a punta completa sin errores.

---

## Sesión 5 — 10/10/2026 · Cliente móvil conectado a un servicio web (Unidad II)

### Petición del estudiante (prompt original, textual)
> *"Convertir la aplicación de la Unidad I (esta) en un cliente móvil conectado a un servicio web. Se debe entregar modificado el proyecto con lo siguiente: Diagrama Cliente → API → Base de datos. Lista de endpoints requeridos. Métodos HTTP utilizados. Modelo JSON de intercambio de información. Servicio Angular preparado para consumir la API. Explicación de la arquitectura propuesta. Evidencia de uso de IA para analizar o mejorar la arquitectura."*

### Prompts por etapa
El trabajo se dividió en pasos. Cada prompt resume lo que se le pidió a la IA en ese paso:

| # | Etapa | Prompt |
|---|-------|--------|
| 1 | Análisis | *"Analizando la estructura actual del proyecto (api/, ionic-app/src/app/core, services, interfaces), dime qué partes ya funcionan como cliente → API → BD y qué le falta para ser un servicio web REST bien definido."* |
| 2 | Diagnóstico del cliente | *"Revisa `api.service.ts`: ¿es la forma recomendada en Angular de consumir una API? Propón cómo separar el token y el manejo de errores del código de las peticiones."* |
| 3 | Mejora de la API | *"Mejora las rutas de la API para que sean REST (`/cuyos/5` en lugar de `cuyos.php?id=5`) sin romper las URLs que ya existen ni el despliegue en XAMPP."* |
| 4 | Nuevo endpoint | *"Agrega un endpoint `GET /health` sin token que confirme que la API y la base de datos responden, y úsalo en Perfil para probar la URL del servidor."* |
| 5 | Seguridad | *"Revisa si algún archivo interno de la API (config.php, helpers.php) se puede abrir desde el navegador y bloquéalo. Haz que las rutas que no existen respondan 404 en JSON."* |
| 6 | Servicio Angular | *"Edita el ApiService para usar HttpClient en lugar de Axios, con un interceptor que agregue el token y otro que convierta los errores en ApiError. Las páginas no deben cambiar."* |
| 7 | Modelo JSON | *"Define en `interfaces/` el formato de todas las respuestas de la API (`ApiResponse<T>`) y un archivo con todas las rutas (`ENDPOINTS`)."* |
| 8 | Pruebas | *"Escribe pruebas unitarias del cliente HTTP con HttpTestingController (token, 400, sin conexión, 401 y caché) y prueba todos los endpoints con curl, incluidos los errores."* |
| 9 | Documentación | *"Con lo anterior, redacta ARQUITECTURA.md: diagrama Cliente → API → BD, lista de endpoints, métodos HTTP, modelo JSON con ejemplos reales, servicio Angular y explicación de la arquitectura."* |

### Lo que encontró la IA en el análisis (etapas 1 y 2)
| Hallazgo | Riesgo / problema | Mejora aplicada |
|---|---|---|
| La app **ya** era cliente → API PHP → MySQL, pero las URLs eran nombres de archivo (`cuyos.php?id=5`) | La API dependía de cómo estaban guardados los archivos, no de los recursos | Rutas REST en `api/.htaccess`: `/cuyos/5`, `/cuyos/5/evaluations`, `/auth/login`... |
| El cliente usaba **Axios**, una librería externa, y el token y los errores estaban dentro de `ApiService` | No es la forma recomendada en Angular, y cada responsabilidad nueva haría crecer el mismo archivo | `HttpClient` + interceptores `authInterceptor` y `apiErrorInterceptor`; se quitó la dependencia `axios` |
| Las rutas estaban escritas a mano en cada servicio (`'/cuyos.php?id=' + id`) | Un cambio de ruta obligaba a buscarla en varios archivos | `core/api-endpoints.ts` con todas las rutas |
| El formato de las respuestas solo estaba "en la cabeza" (`{ cuyos: Cuyo[] }` escrito en cada llamada) | No había un contrato documentado | `ApiResponse<T>` y un tipo por respuesta en `interfaces/api.interface.ts` |
| `config.php` y `helpers.php` se podían pedir por URL | Exponer archivos internos no es buena práctica | `403` con `<FilesMatch>` en `.htaccess` |
| Una ruta inexistente devolvía la página HTML 404 de Apache | El cliente espera siempre JSON | `not_found.php` → `404` en JSON |
| No había forma de comprobar desde el celular si la URL del servidor era correcta | En el APK, una IP mal escrita solo se descubría al fallar el login | `GET /health` + botón **Probar conexión** en Perfil |

### Decisiones técnicas
| Decisión | Motivo |
|---|---|
| Rutas REST con `mod_rewrite` en lugar de un *router* PHP nuevo | Cambio mínimo: los endpoints PHP no se reescriben, XAMPP ya trae `mod_rewrite` y las URLs antiguas siguen funcionando |
| `ApiService` sigue devolviendo `Promise` (`firstValueFrom`) | Las páginas ya usan `async/await`; así el cambio de Axios a HttpClient no tocó ninguna página |
| El *timeout* (8 s) se aplica en el interceptor | Todas las peticiones lo tienen, sin repetirlo en cada servicio |
| `GET /cuyos/{id}/evaluations` solo acepta GET | Es una vista del historial; las evaluaciones se crean siempre en `POST /evaluations` |
| La documentación usa respuestas **reales** de la API | Los ejemplos JSON se copiaron de `curl`, no se inventaron |

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| XAMPP estaba apagado, así que no se podía probar la API | `curl` sin respuesta | Se encendieron Apache y MySQL antes de cambiar nada |
| Error de compilación del test: `'error' is of type 'unknown'` (TS18046) | `ng test` | Indicar el tipo del error capturado (`as ApiError`) |
| En la prueba sin conexión, la consola muestra `504 (Gateway Timeout)` | Prueba de punta a punta | Es lo esperado: lo genera el Service Worker sin red, y el interceptor lo trata como `'network'` |

### Verificación
**API (`curl`):** las 14 rutas REST respondieron como se esperaba: `200`/`201` en éxito, `400` validación, `401` sin token o tras logout, `404` cuyo inexistente y ruta inexistente, `405` con `PATCH`, `403` para `config.php` y `helpers.php`. Las URLs antiguas (`cuyos.php?id=1`) siguen respondiendo `200`, y el *preflight* `OPTIONS` devuelve las cabeceras CORS.

**Pruebas unitarias:** 5 archivos, **17 pruebas aprobadas** (11 anteriores y 6 nuevas de `api.service.spec.ts`). `ng lint` sin errores. `ng build` regeneró `app/`.

**Prueba de punta a punta (Playwright + Edge, contra XAMPP):**
```
[OK] login + lista de cuyos: Coco, Cui, Pelusa
[OK] CREATE -> ¡Copito fue registrado!
[OK] detalle del cuyo 14
[OK] Probar conexión -> Cuyo Saludable API v1.1.0 · base de datos ok
[OK] historial cargado
[OK] offline: lista desde caché: 3 cuyos
[OK] DELETE -> Cuyo eliminado
[OK] logout -> /login

Llamadas a la API:
  POST /api/auth/login
  GET /api/cuyos
  POST /api/cuyos
  GET /api/cuyos/14
  GET /api/cuyos/14/evaluations
  GET /api/health
  GET /api/evaluations
  DELETE /api/cuyos/14
  POST /api/auth/logout
```
La lista confirma que la app ya solo usa las rutas REST nuevas.

### Resultado
Documento [`ARQUITECTURA.md`](ARQUITECTURA.md) con los 7 entregables de la Unidad II, y la versión **v1.1.0** del proyecto.

---

## Sesión 6 — 14/10/2026 y 15/10/2026 · Conectar la app Ionic con una API REST (evidencias)

### Petición del estudiante (prompts textuales)
> *"Si quiero hacer esto: Conectar la aplicación Ionic con una API REST. Entregarán: Petición GET. Petición POST. PUT/PATCH. DELETE. Servicios Angular. Manejo de respuestas y errores. Loading durante las solicitudes. Capturas o video del funcionamiento. Código subido a Git. ¿Qué falta por hacer?"*

> *"Haz los videos y/o capturas del funcionamiento, puedes instalar lo que ocupes para hacerlo de forma autónoma. Además haz las cosas que faltan."*

### Análisis de la IA: qué faltaba
| Requisito | Estado encontrado |
|---|---|
| GET, POST, PUT, DELETE, servicios, errores | Ya cumplidos desde la v1.1 |
| Loading | **Incompleto:** los DELETE, la carga del formulario de edición y "Probar conexión" no tenían indicador |
| Capturas o video | **Faltaban:** no había ninguno en el proyecto |
| Git | **Pendiente:** los cambios de la v1.1 no tenían commit y el repositorio no tiene remoto |

### Qué hizo la IA
1. **Loading en dos niveles:**
   - `loadingInterceptor` + `LoadingService`: una barra de progreso global que aparece en **todas** las peticiones.
   - `LoadingService.run('Eliminando...')` en los 3 DELETE.
   - Spinner al cargar los datos para editar, y botones "Evaluando..." y "Probando...".
2. **Prueba unitaria nueva:** la barra se enciende durante la petición y se apaga aunque falle (18 pruebas en total).
3. **Capturas y video automáticos:** script `docs/evidencias/generar-evidencias.mjs` (Playwright + Edge, contra XAMPP), con 27 capturas y un video MP4 de 1 min 19 s.
   - Agrega un **panel inferior** con cada petición (método, ruta, código HTTP y JSON).
   - Agrega un **retraso de 1.2 s** para que el loading se alcance a ver.
   - Se instalaron `playwright-core` y `ffmpeg-static` en una carpeta temporal, sin tocar las dependencias del proyecto.
4. **Documento** [`EVIDENCIAS.md`](EVIDENCIAS.md): cada requisito con su código y sus capturas.

### Problemas encontrados al revisar las capturas
La IA revisó cada captura antes de darla por buena:

| Problema | Cómo se detectó | Solución |
|---|---|---|
| **Al eliminar, la alerta de confirmación se quedaba abierta** detrás de "Eliminando..." | Captura 19 | Era un detalle real de la app: Ionic espera la promesa del botón antes de cerrar la alerta. Se cambió a `handler: () => void this.delete()` |
| La captura del PUT mostraba los datos **viejos** (520 g) | Captura 13 | El script tomaba la foto antes de que el detalle recargara; ahora espera a ver "610 g" |
| La captura "sin conexión" no mostraba el toast | Captura 22 y un script de diagnóstico | El script recargaba la página y cortaba la red; el componente `ion-toast` se descarga la primera vez que se usa y sin red no pudo cargarse. En uso real no pasa: el Service Worker o el APK ya tienen esos archivos (ver Sesión 3). Se cambió el script para navegar **dentro** de la app, como un usuario |
| Ionic deja páginas ocultas en su pila y el script encontraba la copia oculta | Error de Playwright | Filtrar solo los elementos visibles |
| Faltaba el `ffmpeg` de Playwright para grabar video | Mensaje de error | `playwright install ffmpeg` |

### Verificación
- `ng test`: **5 archivos, 18 pruebas aprobadas**. `ng lint` sin errores. `ng build` regeneró `app/`.
- Recorrido automatizado de **27 pasos** completo, con **0 errores de JavaScript** en la página.

---

## Sesión 7 — 20/10/2026 · Información local y remota: persistencia, sincronización y modo offline (Unidades I + II)

### Petición del estudiante (prompt textual)
> *"Integra los siguientes requerimientos a este proyecto, osea, quiero que el proyecto tenga los siguientes caracteristicas que salen a continuacion: Integrar los conocimientos de las unidades I y II para mantener información local y remota. Entregarán: Persistencia local. Consulta remota. Sincronización de información. Manejo de pérdida de Internet. Recuperación de conexión. Identificación visual de estado offline/online. Diagrama del proceso de sincronización."*

### Análisis de la IA: qué había y qué faltaba (v1.2.0)
| Requisito | Estado encontrado |
|---|---|
| Persistencia local | **Parcial:** caché de lecturas y cola solo para evaluaciones |
| Consulta remota | Cumplido (API REST con `HttpClient`) |
| Sincronización | **Parcial:** solo se subían evaluaciones. No había descarga completa, ni ids temporales, ni protección contra duplicados |
| Pérdida de internet | **Parcial:** crear, editar o eliminar cuyos daba error sin conexión. No se distinguía "sin internet" de "servidor apagado" |
| Recuperación de conexión | **Débil:** dependía del evento `online` del navegador, que no detecta cuándo vuelve el servidor |
| Indicador visual | **Parcial:** solo una franja amarilla al estar offline. Nada al estar en línea ni al sincronizar |
| Diagrama de sincronización | **Faltaba** |

### Qué hizo la IA
1. **Cola de operaciones (patrón *outbox*):** `SyncService.run()` envía directo si hay conexión. Si no, guarda el cambio en `localStorage` y la app lo muestra como hecho ("Sin sincronizar"). Funciona para los 5 tipos de escritura: crear, editar y eliminar cuyos; crear y eliminar evaluaciones.
2. **Ids temporales negativos** para los cuyos creados offline. Al sincronizar se reemplazan por el id real en el resto de la cola, y la pantalla abierta cambia a la URL nueva.
3. **Compactación de la cola:** crear y luego editar = una sola creación; crear y luego eliminar = nada que enviar; varias ediciones = solo la última.
4. **Idempotencia (backend):** columna `client_id` en `cuyos` y `evaluations`. Si la respuesta se pierde y la app reintenta, el servidor responde `200` con el registro que ya existe. Incluye `sql/migracion_v1.3.0.sql` para no perder datos.
5. **Sincronización en dos fases:** subida en orden y luego descarga (`GET /cuyos`, `/evaluations`, `/foods` + ficha e historial de cada cuyo). Se ejecuta al iniciar sesión, al abrir la app, al reconectar, cada 30 s si hay pendientes y manualmente.
6. **Detección de conexión:** `ConnectivityService` distingue "Sin internet" (evento `offline`) de "Servidor no disponible" (petición sin respuesta) y usa un **latido** `GET /health` cada 10 s, sin barra de carga, para detectar la recuperación.
7. **Indicadores visuales:** indicador en la barra superior de todas las páginas (verde / ámbar / azul + número de pendientes), barra gris sin conexión, franja naranja / azul / verde, insignias "Sin sincronizar", contadores en las pestañas y panel "Conexión y sincronización" en Perfil con la cola detallada.
8. **Migración automática** de las evaluaciones que hubieran quedado pendientes en la cola de la v1.2.
9. **Documento [`SINCRONIZACION.md`](SINCRONIZACION.md)** con 4 diagramas Mermaid (proceso completo, secuencia de ejemplo, estados de la conexión y componentes) y **18 capturas** generadas con `docs/sincronizacion/generar-evidencias-sync.mjs`.

### Decisiones técnicas
| Decisión | Por qué |
|---|---|
| Seguir con `localStorage` en vez de IndexedDB | El volumen de datos es pequeño (KB), la API es síncrona y simple de probar, y ya estaba encapsulado en `StorageService` |
| "Gana la última escritura" en conflictos | Es predecible y suficiente para un usuario con sus propios cuyos. La fusión campo por campo sería desproporcionada |
| Si hay cola, las escrituras nuevas también se encolan | Garantiza el orden. Sin esto, una edición en línea podría ser sobrescrita después por una edición vieja que seguía en la cola |
| 404 al eliminar = sincronizado | El objetivo ("que no exista") ya se cumple |
| Confirmar la reconexión con `/health` | El evento `online` del navegador solo indica que hay red, no que el servidor responda |

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| El aviso verde "Conexión restablecida" nunca se veía | Recorrido con Playwright (paso 14) | Duraba 4 s desde la reconexión, pero la sincronización tarda más. Ahora se muestra **al terminar** de sincronizar (`SyncService.justReconnected`) |
| En el servidor de pruebas, la ficha de un cuyo se quedaba cargando | Captura de error + script de diagnóstico | No era un error de la app: en `php -S`, `filter_input(INPUT_GET)` no ve los parámetros que agrega el *router*. Se ajustó **solo la copia de prueba**. Con Apache `mod_rewrite` sí funciona |
| No aparecía el toast "Sin conexión" en el recorrido | Script de diagnóstico | El script bloquea el Service Worker, y `ion-toast` se descarga la primera vez que se usa. Igual que en la Sesión 6, el script ahora precarga los archivos como lo haría el Service Worker |
| La pestaña "Mis cuyos" seguía mostrando el detalle abierto antes | Error de Playwright | Ionic conserva la pila de cada pestaña; el script toca dos veces la pestaña para volver a la raíz |

Para no tocar la base `cuyo_app` del estudiante, las pruebas se hicieron en una base aparte (`cuyo_app_test`) con el servidor integrado de PHP en el puerto 8099.

### Verificación
- `ng test`: **6 archivos, 36 pruebas aprobadas** (las de `SyncService` pasaron de 4 a 16; 4 nuevas de `ConnectivityService` y 2 de `ApiService`). `ng lint` sin errores. `ng build` regeneró `app/`. `php -l` sin errores.
- `curl`: mismo `client_id` dos veces → `201` y luego `200` con el mismo id; `client_id` inválido → `400`; sin `client_id` → igual que antes.
- **Recorrido automatizado de 18 pasos:** en línea → sin internet (leer, editar, crear, evaluar, eliminar) → servidor apagado → recargar la app → recuperación → sincronización → respuesta perdida y reintento. Al final se verificó contra la API: cada registro existe **una sola vez**, los cambios llegaron y la cola quedó vacía.

---

## Sesión 8 — 22/10/2026 · Multimedia e interacción gráfica

### Petición del estudiante (texto de la actividad, pegado tal cual)
> *"Agregar a la aplicación un elemento multimedia o una interacción gráfica relacionada con su proyecto. Ejemplos: cámara, fotografías, galería, audio, archivos, animaciones, gráficos, componentes visuales interactivos. Entregarán: Funcionalidad integrada en la aplicación. Interfaz Ionic responsiva. Evidencia en dispositivo/emulador. Código fuente. Video corto. Registro del proceso seguido con IA."*

### Análisis y propuesta de la IA
La IA buscó elementos que aportaran algo real al tema de la app (cuidar la dieta de un cuyo), en lugar de un adorno:

| Opción | Decisión |
|---|---|
| **Foto del cuyo** (cámara + galería) | **Elegida.** Cada cuyo se reconoce por su foto y cubre cámara, fotografías y galería |
| **Gráfica de evolución del puntaje** | **Elegida.** Responde una pregunta útil ("¿su dieta está mejorando?") y es un componente visual interactivo con animación |
| Audio / archivos | **Descartada.** No aportaban al objetivo de la app |

También revisó el entorno antes de programar. Android Studio estaba instalado y había un SDK en `D:\Android`, pero la imagen del emulador estaba **vacía** (descarga incompleta) y faltaban las *command-line tools*.

### Qué hizo la IA
1. **Entorno Android:** instaló las *command-line tools* en el SDK del estudiante, descargó la imagen `android-36;google_apis;x86_64` y creó el emulador `Cuyo_Pixel_7`. Durante la primera compilación, Gradle instaló solo Build-Tools 35 y la plataforma 36 (las licencias ya estaban aceptadas).
2. **Foto del cuyo:** `@capacitor/camera` 8 con la API nueva (`takePhoto` / `chooseFromGallery`; la IA leyó los tipos del paquete porque `getPhoto` quedó obsoleto) + `@ionic/pwa-elements` para la cámara en el navegador. La app recorta la foto a 480×480 JPEG (~40 KB) en el dispositivo, la elige desde un `ion-action-sheet` y la muestra en un visor `ion-modal`.
3. **Backend:** columnas `photo` (MEDIUMBLOB) y `photo_type`. Validación con `getimagesizefromstring`, comprobación del tipo MIME y límite de 512 KB. La foto solo se actualiza si viene en el cuerpo. Incluye `sql/migracion_v1.4.0.sql`.
4. **Gráfica interactiva** (`ScoreChartComponent`): SVG propio con franjas por nivel, línea animada, puntos tocables (también con teclado) y detalle con acceso a la evaluación. La geometría está en una función pura con pruebas.
5. **Interfaz responsiva:** la ficha del cuyo pasa a dos columnas desde 768 px.
6. **Integración con la sincronización (v1.3):** la foto funciona sin conexión. La IA detectó un caso que perdía datos: al unir dos ediciones offline del mismo cuyo, la segunda (sin foto) borraba la foto de la primera. Corrigió la unión y agregó una prueba.
7. **Login con "Servidor":** al preparar el APK, la IA notó que una app recién instalada no podía entrar, porque la URL solo se cambiaba en Perfil (que requiere sesión). Agregó la opción en el login.
8. **Evidencias automáticas:**
   - **Navegador** (`generar-evidencias-web.mjs`): Edge emulando un Pixel 7 táctil, con la cámara web simulada por Chromium (`--use-file-for-fake-video-capture`) transmitiendo una ilustración del cuyo. 15 capturas, incluidos tableta y PC.
   - **Emulador** (`generar-evidencias-android.mjs`): instala el APK, controla el WebView con Playwright para Android, toca la cámara y el selector de fotos nativos con `uiautomator` + `adb input` y graba el video con `screenrecord`. 11 capturas y un video de 1 min 39 s.
   - Las fotos de prueba son **ilustraciones dibujadas por la IA en SVG** (`generar-fotos-prueba.mjs`), no imágenes descargadas de internet.

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| Imagen del emulador vacía y sin `sdkmanager` | `ls` de la carpeta `system-images` | Instalar *command-line tools* + imagen Android 36 y crear el AVD con `avdmanager` |
| `Invalid file path` al compilar con Gradle | Log de Gradle | En `local.properties`, `D\:\Android` se leía como `D:Android`. Se usó `sdk.dir=D:/Android` |
| `adb push` a `/sdcard/...` fallaba | Mensaje de adb | Git Bash convertía la ruta del dispositivo a una ruta de Windows: `MSYS_NO_PATHCONV=1` |
| Playwright no se conectaba al WebView por CDP | "Browser context management is not supported" | Se usó la API `_android` de Playwright, hecha para WebViews de Android |
| Capturas tomadas antes de que apareciera la pantalla nativa (galería) | Revisión de la captura 07 | El script ahora espera el elemento nativo con `uiautomator` antes de capturar |
| TypeScript perdía el tipo de `op` dentro de un *callback* | Error TS2339 al compilar | Guardar `op.cuyo_id` en una constante antes del `find` |
| La tarjeta de la gráfica mostraba "100 **Pts**" | Revisión de la captura | `text-transform: capitalize` se aplicaba a toda la línea; se limitó al nivel |

### Verificación
- `ng test`: **8 archivos, 48 pruebas aprobadas** (12 nuevas). `ng lint` y `php -l` sin errores. `ng build` y `gradlew assembleDebug` correctos.
- API: foto válida → 200; editar sin foto la conserva; texto disfrazado de imagen, tipo que no coincide y > 512 KB → 400; `null` la quita.
- Recorrido completo en el navegador y en el **emulador Android** con el APK instalado, sin errores de JavaScript.
- Las pruebas usaron la base aparte `cuyo_app_test` (la base `cuyo_app` del estudiante no se tocó).

---

## Sesión 9 — 06/11/2026 · Versión 2.0 (integración final)

### Petición del estudiante (texto de la actividad, pegado tal cual)
> *"Entregarán la versión 2.0 con: Todo lo desarrollado en Unidad I. Arquitectura Cliente-Servidor. API REST. CRUD remoto. Persistencia local. Sincronización. Manejo de errores de red. Elemento multimedia. Interfaz funcional. Repositorio. APK/demostración. Documentación de endpoints. Bitácora de IA."*

### Análisis de la IA
La IA comparó cada punto con lo que ya existía en el proyecto (v1.4.0):

| Requisito | Estado encontrado | Qué faltaba |
|---|---|---|
| Unidad I, arquitectura, API REST, CRUD, persistencia, sincronización, errores de red, multimedia, interfaz | Ya implementados (Sesiones 3 a 8) | Integrarlos y presentarlos como versión 2.0 |
| Repositorio | Commits y tags hasta `v1.4.0`; cambios de documentos sin commit | Commit y tag `v2.0.0` |
| APK / demostración | APK 1.4 y videos parciales por tema | APK 2.0 y **una demostración completa** de punta a punta |
| Documentación de endpoints | Lista en `ARQUITECTURA.md`, escrita antes de la foto y del `client_id` | **Documento dedicado** y actualizado |
| Bitácora de IA | Sesiones 1 a 8 | Esta sesión |

### Qué hizo la IA
1. **Versión 2.0.0** en todos los lugares donde aparece: app (`package.json`, Perfil), API (`/health`) y APK (`versionCode 2`, `versionName 2.0.0`).
2. **`ENDPOINTS.md`:** referencia de los 14 endpoints (convenciones, códigos, idempotencia, cuerpos, reglas de validación y del puntaje). Para no escribir ejemplos inventados, primero se ejecutó un script (`docs/v2/probar-endpoints.py`) que recorre los 14 endpoints y los casos de error contra la API real: 22 llamadas, todas con el código esperado. Los ejemplos del documento son esas respuestas.
3. **Demostración completa en el emulador** (`docs/v2/generar-demo-android.mjs`) en un solo video de 1 min 54 s: login → CRUD con foto de la galería → evaluar → gráfica → **modo avión real** del emulador → cambio sin conexión → sincronización automática → eliminar → Perfil 2.0.0.
4. **README** con una tabla que relaciona cada requisito de la v2.0 con su evidencia.

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| **En el APK la app no se daba cuenta de que el celular perdió la red** | En la demo, al activar el modo avión la app siguió diciendo "En línea" | El WebView de Android solo informa los cambios de red (`navigator.onLine`, eventos `online`/`offline`) si la app tiene el permiso `ACCESS_NETWORK_STATE`; el proyecto de Capacitor solo traía `INTERNET`. Se agregó el permiso al `AndroidManifest.xml`. En la versión web no pasaba, por eso no se había visto. Después del cambio la barra se pone gris al instante |
| Acentos y emojis dañados en la base de prueba ("pu├▒ado") | Las respuestas capturadas para `ENDPOINTS.md` | El cliente `mysql` de la consola de Windows importó el SQL con otra codificación. Se importa con `--default-character-set=utf8mb4` (anotado en el README). phpMyAdmin no tiene este problema |
| El APK se instaló en un emulador que no era el de la prueba | `adb devices` mostraba dos emuladores (uno Android 13 abierto por el estudiante) | Todos los comandos se dirigieron al emulador correcto con `adb -s` / `ANDROID_SERIAL`, sin tocar el otro |
| `uiautomator dump` terminaba con error 137 | Error del script de la demo | Con dos dispositivos, el controlador de Playwright para Android ocupaba el servicio de accesibilidad. Se dejó de usar `uiautomator` |
| El emulador mostraba "System UI isn't responding" y perdía toques | Capturas del script | Con dos emuladores la PC quedó sin memoria (load average ~14). Se cerró el aviso, se desactivaron las animaciones solo en el emulador de prueba y el script repite el toque hasta que la app vuelve al frente |

### Verificación
- `ng test`: **8 archivos, 48 pruebas aprobadas**. `ng lint` y `php -l` sin errores. `ng build` y `gradlew assembleDebug` correctos.
- API: 22 llamadas a los 14 endpoints y a los casos de error, todas con el código esperado (200, 201, 400, 401, 404, 405).
- Demostración completa en el emulador Android 16 con el APK 2.0.0: 13 capturas y video, sin errores.
- Las pruebas usaron la base aparte `cuyo_app_test`; la base `cuyo_app` del estudiante no se tocó.

---

## Sesión 10 — 16/11/2026 · Geolocalización real (v2.1.0)

### Petición del estudiante (texto de la actividad, pegado tal cual)
> *"Incorporar geolocalización real a la aplicación. Entregarán: Solicitud adecuada de permisos. Obtención de latitud y longitud. Visualización de coordenadas. Una funcionalidad basada en ubicación. Manejo de errores/permisos rechazados. Captura o video desde dispositivo."* El estudiante pidió además la carpeta de entregables con un peso menor a 50 MB.

### Propuesta de la IA
Se buscó una funcionalidad útil para el tema de la app. Los cuyos son muy sensibles a la temperatura: no sudan, sufren golpe de calor desde unos 27–28 °C y tampoco toleran el frío. La propuesta fue una pestaña **Entorno** que usa la ubicación real para consultar el clima local (Open-Meteo, sin clave) y dar recomendaciones según el riesgo para los cuyos.

### Qué hizo la IA
1. **`@capacitor/geolocation` 8.2.4.** La IA leyó la documentación del paquete para conocer sus códigos de error (`OS-PLUG-GLOC-XXXX`) y los del navegador (1, 2, 3).
2. **Permisos bien solicitados:**
   - se explica para qué se usa la ubicación antes del diálogo del sistema;
   - solo se pide la ubicación mientras la app está en uso;
   - el estado del permiso es visible;
   - los permisos están declarados en el `AndroidManifest.xml`.
3. **`LocationService`:** obtiene latitud, longitud, precisión y altitud con alta precisión y un tiempo límite, guarda la última posición y traduce los errores a 4 casos con su mensaje.
4. **Coordenadas** en decimal y en grados-minutos-segundos, y un **mapa** propio con teselas de OpenStreetMap (proyección Web Mercator) y círculo de precisión.
5. **Clima para los cuyos:**
   - 5 niveles (frío, fresco, ideal, calor, peligro), con ajuste por humedad y aviso por la máxima o mínima del día;
   - el clima se consulta sin los interceptores de la app, para no enviar el token a un servicio externo.
6. **Evidencia en el emulador Android 16:** un script fija el GPS con `adb emu geo fix` (Durango y Mazatlán), toca el diálogo real de permisos, apaga la ubicación y graba el video.

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| **Tras un primer "No permitir", Android mostraba un segundo diálogo de inmediato** | En la prueba, el permiso quedaba bloqueado para siempre (`USER_FIXED`) con una sola acción del usuario | Android no responde `denied` tras el primer rechazo, sino `prompt-with-rationale`. El código lo tomaba como "aún se puede pedir", seguía con `getCurrentPosition()` y el plugin pedía otra vez. Ahora cualquier respuesta distinta de "concedido" justo después del diálogo es un rechazo. Se agregó una prueba |
| Tras un rechazo, "Intentar de nuevo" no volvía a mostrar el diálogo | Prueba en el emulador | Con el permiso en `denied` la app se rendía sin preguntar. Ahora siempre lo pide si no está concedido, y Android decide: lo muestra tras un primer rechazo y responde "denied" sin diálogo si ya se rechazó dos veces |
| La clasificación de errores confundía "pedir activar la ubicación fue rechazado" (`0009`) con un permiso rechazado | Revisión del código (el mensaje contiene "denied") | Se clasifica primero por código y solo después por el texto |
| La primera posición salía en Mountain View, California | Captura de la demo | Era la posición por defecto del emulador: el `geo fix` se envió antes de que el proveedor de ubicación estuviera listo. El script lo envía de nuevo justo antes de conceder el permiso |
| Android 16 mostraba su aviso "No location access" encima de la app | Captura de la demo | El script lo cierra; el mensaje de la app queda visible debajo |
| Los toques del script a veces no llegaban al diálogo, y al repetirlos a ciegas se tocaba "No permitir" dos veces | Diagnóstico con `dumpsys package` | Solo se repite el toque si el mismo botón sigue en pantalla |
| Una prueba esperaba una tesela de mapa incorrecta | Falla de Vitest | El valor esperado de la prueba estaba mal; se verificó con la fórmula de la wiki de OpenStreetMap |
| Los estilos de la página excedían el límite de 2 KB | Advertencia de `ng build` | Se movió un estilo reutilizable a `global.scss` y se reutilizó la clase `.hint` |

### Verificación
- `ng test`: **11 archivos, 71 pruebas aprobadas** (23 nuevas). `ng lint` sin errores. `ng build` sin advertencias. `gradlew assembleDebug` correcto.
- Recorrido completo en el emulador (8 capturas y video de 1 min 57 s): rechazo del permiso, reintento y concesión, coordenadas y clima reales de Durango, ubicación apagada, y cambio a Mazatlán.

---

## Sesión 11 — 19/11/2026 · Sensores del dispositivo (v2.2.0)

### Petición del estudiante (texto de la actividad, pegado tal cual)
> *"Investigar e implementar al menos un sensor o capacidad física disponible desde Capacitor/web APIs. Ejemplos: acelerómetro, orientación, movimiento, cámara, GPS, vibración, red, batería. Entregarán: Aplicación leyendo el sensor. Datos mostrados en pantalla. Explicación del evento o información obtenida. Código. Video de funcionamiento en dispositivo. Prompt utilizado para investigar la API y validación posterior de la solución."* Se pidió además el mismo formato de entregables de las actividades anteriores.

### Propuesta de la IA
La app ya usaba la cámara (v1.4), el estado de la red (v1.3) y el GPS (v2.1), así que se eligieron sensores nuevos: **acelerómetro, giroscopio y orientación**, con la **vibración** como salida. La funcionalidad propuesta fue un **modo traslado**: con el teléfono sobre la transportadora, la app mide las sacudidas y la inclinación durante el viaje al veterinario, una de las situaciones que más estresan a un cuyo.

### Qué hizo la IA
1. **Investigación:** se instaló `@capacitor/motion` 8.0.1 y `@capacitor/haptics` 8.0.2 y se leyó su código. `@capacitor/motion` no tiene parte nativa: en Android usa los eventos `devicemotion` y `deviceorientation` del WebView.
2. **Prueba previa en el emulador:** antes de diseñar la pantalla se comprobó que la consola del emulador (`adb emu sensor set`) llega hasta el WebView, y se midieron la frecuencia (63 por segundo), las unidades y la precisión (0.1).
3. **`MotionService`:**
   - procesa todas las lecturas, pero redibuja solo 10 veces por segundo, con el pico de cada intervalo;
   - descarta lecturas vacías;
   - detecta cuando no hay sensor (3 s sin datos), cuando no hay https y cuando iOS rechaza el permiso;
   - vibra en cada sacudida fuerte.
4. **Cálculos en funciones puras** (`shared/motion.ts`): intensidad sin gravedad, nivel, sacudidas con 800 ms de separación, inclinación, nivel de burbuja, filtro pasa-bajos y calificación del traslado.
5. **Pestaña Traslado:** gráfica SVG en vivo, tabla con los 3 ejes de cada sensor, nivel de burbuja, resumen con recomendaciones y la explicación de cada dato dentro de la app.
6. **Evidencia:** un script simula el viaje desde la consola del emulador (reposo, camino, 3 baches, curva e inclinación), graba el video y guarda el registro de vibraciones de Android.

### Validación posterior
Cada afirmación de la investigación se comprobó: los valores enviados a los sensores virtuales se compararon con los que muestra la app. Las 11 comprobaciones están en `SENSORES.md` §6. Tres afirmaciones resultaron incorrectas o incompletas:
- **La documentación del plugin está mal:** `orientation` entrega ángulos, no grados por segundo.
- **Chrome calcula la aceleración lineal** cuando el dispositivo no tiene ese sensor, y redondea todos los valores a 0.1.

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| El nivel de burbuja saltaba a "Inclinada" con cada bache | Captura de la primera grabación | Se usa la gravedad filtrada (pasa-bajos de 400 ms) en lugar de la lectura cruda. Se agregó una prueba |
| 5 sacudidas contadas para 3 baches | Resumen de la primera grabación | El simulador inclinaba la transportadora de golpe y Chrome lo calcula como aceleración. Ahora la inclinación es gradual (1.5 s), como en la realidad: 3 baches = 3 sacudidas |
| El APK no mostraba la pestaña nueva | Primera prueba en el emulador | `ng build` compila para XAMPP; el APK se arma con `npm run build:mobile` |
| La foto del inclinado mostraba 26° en lugar de 29.8° | Comparación con el valor calculado | La captura se tomaba antes de que el filtro terminara de ajustarse; se dio más tiempo a ese paso y la app muestra 30° |
| Una prueba de la gráfica esperaba `316.0` | Falla de Vitest | El valor correcto es 315.95 → `315.9`; el error estaba en la prueba |

### Verificación
- `ng test`: **13 archivos, 89 pruebas aprobadas** (18 nuevas). `ng lint` sin errores. `ng build` sin advertencias. `gradlew assembleDebug` correcto.
- Recorrido en el emulador (10 capturas y video de 1 min 22 s): el acelerómetro, el giroscopio y la inclinación coinciden con los valores enviados, y Android registró 3 vibraciones para los 3 baches.

---

## Sesión 12 — 20/11/2026 · Reglas de contexto (v2.3.0)

### Petición del estudiante (texto de la actividad, pegado tal cual)
> *"Crear reglas para que el comportamiento de la aplicación cambie dependiendo del contexto. Ejemplo: Si el usuario se encuentra dentro de determinada zona y existe conexión a Internet, habilitar cierta funcionalidad. Entregarán: Por lo menos dos variables de contexto. Tres reglas de decisión. Código funcional. Diagrama de reglas. Evidencia de al menos tres escenarios de prueba. Documento corto explicando cómo la IA ayudó a diseñar las reglas."* El estudiante pidió usar la misma estructura de los entregables anteriores.

### Propuesta de la IA
La zona del ejemplo se convirtió en la **casa de los cuyos**, un punto con un radio que el usuario guarda, porque el clima que les afecta es el de donde viven. Se usaron 5 variables, 4 de ellas ya medidas en entregas anteriores:
- conexión;
- zona por GPS;
- clima de la casa;
- batería (nueva, con `@capacitor/device`);
- traslado en curso.

Con ellas se definieron 4 reglas SI / Y / ENTONCES:
- **R1**, clima de la casa en vivo: el ejemplo de la actividad;
- **R2**, alerta de calor o frío;
- **R3**, sugerir el modo traslado;
- **R4**, ahorro de batería.

R4 tiene prioridad sobre R1 en la actualización automática.

### Qué hizo la IA
1. **Motor de reglas en funciones puras** (`shared/context-rules.ts`): `buildContext` convierte los datos crudos en variables, y `evaluateRules` evalúa las reglas. Cada condición guarda el valor comparado para explicarlo en pantalla. Los umbrales quedan juntos en `LIMITS`.
2. **`ContextService`:** las variables son *signals*, así que las reglas se recalculan solas. Dos efectos aplican las decisiones: R1 trae el clima de la casa y R4 pone el modo traslado en ahorro. El GPS solo se lee si el permiso ya está concedido.
3. **La app cambia según las reglas:**
   - avisos en Mis cuyos;
   - mapa oculto en Entorno (R4);
   - traslado sin gráfica ni vibración (R4);
   - pantalla **Contexto y reglas** con las variables en vivo, las decisiones y cada regla condición por condición.
4. **Pruebas:** una tabla de 13 escenarios con las reglas que deben quedar activas, más pruebas del servicio.
5. **Evidencia:** un script cambia las variables desde fuera de la app (GPS, modo avión y batería del emulador) y graba un video por escenario.
6. **Diagrama de reglas y documento corto** sobre cómo ayudó la IA (`docs/reglas/`).

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| **La IA instaló el APK en otro emulador del estudiante** (`Anaquel_Pruebas`), que se había abierto aparte. Tomaba el primer dispositivo de la lista | Al ver dos emuladores en `adb devices`, se revisó el nombre de cada uno con `adb emu avd name` | Se comprobó que la app no existía antes en ese emulador (su fecha de instalación era la de ese momento) y se desinstaló, junto con un archivo de prueba. Desde entonces, todos los comandos indican el emulador de forma explícita (`-s emulator-5556`) |
| El último clima guardado podía ser de otra ciudad y provocar una alerta falsa en casa | Revisión del diseño | Solo cuenta como "clima de la casa" si se consultó a 15 km o menos. Hay una prueba con el clima de Mazatlán y la casa en Durango |
| R1 (actualizar el clima) y R4 (ahorrar batería) chocaban | Revisión del diseño | Prioridad de R4: pausa la actualización automática y la regla R1 lo explica en pantalla. Hay una prueba |
| En la demo, la zona no cambiaba al mover el GPS | Captura del error: "En casa (a 0 m)" | Dos causas. (1) En el script: Ionic pasa el `aria-label` del `<ion-button>` al botón interno, así que el selector no encontraba el botón de actualizar. (2) En la app: `getCurrentPosition` acepta una ubicación de hasta 30 s (`maximumAge`), y justo después de mover el GPS devolvía la anterior. Es un comportamiento aceptable (la zona se actualiza en menos de 30 s); se documentó y el script reintenta |
| El emulador se cerró a mitad de la primera grabación | El emulador desapareció de `adb devices` | Se volvió a abrir y se repitió la demo completa |
| Una prueba esperaba el título "Calor peligroso" | Falla de Vitest | El título real del nivel es "Peligro de golpe de calor"; el error estaba en la prueba |
| El diagrama se veía enredado (líneas cruzadas) | Revisión de la imagen | Se reorganizó de izquierda a derecha, una fila por regla |

### Verificación
- `ng test`: **15 archivos, 113 pruebas aprobadas** (24 nuevas). `ng lint` sin errores. `ng build` sin advertencias. `gradlew assembleDebug` correcto.
- 5 escenarios en el emulador, con capturas y un video por escenario: en casa con clima ideal, en casa con calor, sin internet, fuera de casa (y durante un traslado) y batería baja.

---

## Sesión 13 — 25/11/2026 · Integración final y auditoría técnica (v3.0.0)

### Petición del estudiante (texto de la actividad, pegado tal cual)
> *"Realizar la integración final del sistema y auditar técnicamente el código desarrollado con apoyo de IA. Entregarán: Aplicación integrada. Lista de pruebas realizadas. Tabla de errores encontrados. Correcciones aplicadas. Identificación de código generado con IA. Ejemplo de código incorrecto sugerido por IA y cómo fue corregido. Repositorio actualizado. APK preliminar."*

### Qué hizo la IA
1. **Integración:** versión 3.0.0 en la app, la API y el APK (versionCode 6), con todo lo desarrollado de la v0.1 a la v2.3.
2. **Auditoría estática:**
   - revisión de seguridad de la API (consultas preparadas, permisos por usuario, contraseñas, tokens, CORS);
   - `php -l`, `ng lint` y `npm audit`;
   - Android Lint y revisión del manifiesto del APK con `aapt2`.
3. **Auditoría dinámica:**
   - una batería nueva de **40 casos con resultado esperado** para la API (`docs/auditoria/pruebas-api.py`), ejecutada sobre la API v2.0.0 y sobre la v3.0.0;
   - las 113 pruebas unitarias;
   - **regresión en Android:** las demostraciones de la v2.0, v2.1, v2.2 y v2.3 sobre el APK final.
4. **15 errores encontrados y corregidos**, con la prueba que confirma cada corrección (`AUDITORIA.md` §3 y §4).
5. **Identificación del código generado con IA** por módulo, y el **ejemplo de código incorrecto** de la IA (permiso de ubicación), tomado del historial real de la Sesión 10.

### Problemas encontrados y cómo se resolvieron
| Problema | Cómo se detectó | Solución |
|---|---|---|
| La API dependía de Apache: `filter_input` no veía el `?id=` agregado por un router (E-01). Las pruebas anteriores usaban **una copia parchada** de la API y escondían el error | La batería nueva sobre los archivos reales: 8 casos fallaban por la misma causa | `filter_var($_GET[...])`. Las pruebas ahora usan los archivos reales con un router (`router-pruebas.php`) y `config.php` acepta el nombre de la base por variable de entorno |
| El login aceptaba la contraseña con espacios alrededor (E-02); el email o el nombre como arreglo daban 500 (E-03, E-04); los tokens vencidos nunca se borraban (E-05) | Casos de la batería | Sin `trim()` en la contraseña, `body_string()` para los campos de texto, y limpieza de tokens al iniciar sesión |
| **La base `cuyo_app` del XAMPP del estudiante es de la v0.1** (sin la tabla `cuyos`) y `/health` decía "ok" (E-06) | Al comprobar que las pruebas no tocaran esa base | `/health` revisa el esquema y responde 503 con la instrucción de importar `sql/cuyo_app.sql`. La app muestra ese motivo (E-07). La base del estudiante **no se modificó** |
| 9 vulnerabilidades en Angular 22.0.1 (E-08) | `npm audit` | Actualización a 22.3.0. npm rechazaba la actualización por un conflicto de dependencias entre pares, que se resolvió quitando del `package-lock.json` solo las entradas de `@angular/*` |
| `allowBackup="true"` copiaba el token y la cola offline al respaldo (E-09); Android Lint marcaba un error de `local.properties` y el orden del manifiesto (E-10, E-11) | Revisión del manifiesto y Android Lint | `allowBackup=false` con reglas de extracción; ruta escapada; permisos antes de `<application>` |
| **Error de integración:** Entorno marcaba como "Guardadas" las coordenadas que las reglas de contexto acababan de actualizar (E-12) | Revisión de los puntos donde dos módulos comparten datos | La etiqueta depende de la antigüedad real de la lectura |
| Una prueba del historial pasaba aunque el filtro no funcionara (E-13), y la demo de la v2.0 dependía de datos de demos anteriores (E-14) | Revisión de las pruebas y regresión en Android | Pruebas con un segundo cuyo, y el historial de Pelusa se crea por la API antes de la demo |
| Los scripts de demostración fallaban al cerrar una grabación que ya había terminado y a veces no terminaban; uno siguió corriendo en paralelo con el siguiente sobre el mismo emulador (E-15) | Una captura de error con hora anterior a la corrida y procesos vivos en Windows | Cierre tolerante, `process.exit()` al final, tiempo límite por demo (que cuenta como falla) y regresión repetida desde cero |
| **El disco C: del estudiante quedó casi lleno** (950 MB y luego 85 MB): el emulador no arrancaba y la compilación fallaba | Mensajes del emulador y de Gradle | El emulador del proyecto (5 GB, creado por la IA) se movió a D:, se arranca con sus archivos temporales en D: y sin guardar un *snapshot* al cerrar. No se borró nada del estudiante |
| Un teléfono físico y otro emulador del estudiante estaban conectados | `adb devices` | Todos los comandos se dirigieron explícitamente al emulador del proyecto |

### Verificación
- `ng test`: **113 pruebas aprobadas**. `ng lint` sin errores. `ng build` sin advertencias. `npm audit`: 0 vulnerabilidades. Android Lint: 0 errores.
- API: **25 de 40** casos con la v2.0.0 → **40 de 40** con la v3.0.0.
- Regresión en Android: ver `AUDITORIA.md` §2.

---

## Uso responsable de la IA

- **Lo generado por la IA se verificó:** ningún cambio se dio por terminado sin compilarlo, ejecutarlo y probarlo, incluidos los casos de error.
- **Los datos del estudiante se protegieron:** antes de cambiar el esquema se respaldó la BD y se migraron sus evaluaciones.
- **No se modificó el sistema sin permiso:** por ejemplo, se usó un Node portable en lugar de actualizar el Node instalado.
- **Límites de la IA:** la IA no sube nada a GitHub por su cuenta; subir el repositorio queda a cargo del estudiante. Desde la Sesión 8, el APK se compila y prueba en el emulador del SDK de este equipo (ver README).

---

## Reflexión del estudiante

> *Sección para completar por el estudiante.*

- **¿Qué partes entendí y puedo explicar sin ayuda?**
- **¿Qué cambié o corregí de lo que propuso la IA, y por qué?**
- **¿Qué aprendí? (ej. Service Worker, signals, transacciones, CORS…)**
- **¿Qué haría diferente o qué mejoraría en una versión 1.1?**
