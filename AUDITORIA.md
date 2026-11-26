# Integración final y auditoría técnica — Cuyo Saludable v3.0.0

La versión **3.0.0** integra en una sola app todo lo desarrollado:
- **Unidad I:** CRUD de cuyos y evaluador de dietas.
- **Unidad II:** API REST, sincronización sin conexión y multimedia.
- **v2.1 a v2.3:** geolocalización, sensores y reglas de contexto.

Todo el código se desarrolló con apoyo de IA. Por eso se **auditó técnicamente**:
- se volvieron a ejecutar todas las pruebas sobre la versión final;
- se escribieron pruebas nuevas, con un resultado esperado, para la API;
- se revisaron la seguridad y la configuración de Android;
- cada error encontrado se corrigió y se volvió a probar.

| Requisito | Dónde se cumple |
|---|---|
| **Aplicación integrada** | §1: 9 módulos en una sola app, versión 3.0.0 en la app, la API y el APK |
| **Lista de pruebas realizadas** | §2: 11 tipos de prueba con más de 150 casos, todos aprobados al final |
| **Tabla de errores encontrados** | §3: 15 errores, con cómo se detectó cada uno y su gravedad |
| **Correcciones aplicadas** | §4: la corrección de cada error y la prueba que la confirma |
| **Identificación de código generado con IA** | §5: por módulo, con su sesión de la bitácora y su commit |
| **Ejemplo de código incorrecto sugerido por IA y su corrección** | §6: el permiso de ubicación que se bloqueaba para siempre (código real, antes y después) |
| **Repositorio actualizado** | §7: commits y etiqueta `v3.0.0` |
| **APK preliminar** | §8: `cuyo-saludable-v3.0.0.apk` |

---

## 1. Aplicación integrada

| Módulo | Versión | Qué hace | Dónde está en la app |
|---|---|---|---|
| Sesión y servidor | v1.0 · v1.2 | Login con token, servidor configurable, cierre de sesión | Login · Perfil |
| CRUD de cuyos | v1.0 · v1.2 | Crear, ver, editar y eliminar cuyos en la API | Mis cuyos |
| Evaluador de dietas | v0.1 · v1.2 | "Carrito" de alimentos con puntaje, nivel y recomendaciones | Evaluar · Historial |
| Información local y sincronización | v1.3 | Copia local, cola de cambios sin conexión, reintento automático, idempotencia con `client_id` | Todas · Perfil |
| Multimedia | v1.4 | Foto del cuyo (cámara o galería) y gráfica interactiva del puntaje | Detalle del cuyo |
| Manejo de conexión y errores | v1.3 · v2.0 | Detecta la pérdida de red, mensajes claros, interfaz en gris sin conexión | Todas |
| Geolocalización | v2.1 | Ubicación real, mapa y clima con su riesgo para los cuyos | Entorno |
| Sensores | v2.2 | Acelerómetro, giroscopio y orientación: sacudidas e inclinación del traslado, con vibración | Traslado |
| Reglas de contexto | v2.3 | 5 variables y 4 reglas que cambian la app (clima en casa, alertas, sugerir traslado, ahorro de batería) | Mis cuyos · Perfil → Contexto y reglas |

**Puntos de integración revisados** (módulos que comparten datos):
- **Reglas de contexto y Entorno:** comparten la ubicación y el clima. Se encontró y corrigió el error E-12.
- **Reglas de contexto y Traslado:** R4 pone el traslado en ahorro de batería; el traslado en curso apaga R3.
- **Sincronización y conexión:** la conexión decide R1 y R2, y también pausa la sincronización.
- **API y app:** la versión es la misma en las dos (3.0.0) y en el APK (versionCode 6).

## 2. Lista de pruebas realizadas

| # | Prueba | Herramienta | Alcance | Resultado final |
|---|---|---|---|---|
| 1 | Pruebas unitarias | Vitest (`ng test`) | 15 archivos: servicios, cálculos, componentes, reglas de contexto, sincronización | **113 de 113 aprobadas** |
| 2 | Análisis estático de TypeScript y plantillas | `ng lint` (angular-eslint) | Todo `src/` | **Sin errores** |
| 3 | Compilación de producción | `ng build` (web y móvil) | Presupuestos de tamaño incluidos | **Sin errores ni advertencias** |
| 4 | Vulnerabilidades de dependencias | `npm audit --omit=dev` | Dependencias que llegan al APK | 9 vulnerabilidades → **0** (E-08) |
| 5 | Sintaxis de PHP | `php -l` | Los 10 archivos de la API | **Sin errores** |
| 6 | **Auditoría de la API** | `docs/auditoria/pruebas-api.py` (nueva) | 40 casos con resultado esperado: tokens, contraseñas, tipos de datos, acceso entre usuarios, inyección SQL, fotos, idempotencia, cascadas, rutas y esquema de la base | v2.0.0: **25 de 40** → v3.0.0: **40 de 40** |
| 7 | Revisión de seguridad de la API | Lectura del código | Consultas preparadas, permisos por usuario, contraseñas, tokens, CORS, errores | 2 hallazgos (E-02, E-05) y riesgos aceptados (§9) |
| 8 | Análisis de Android | Android Lint (`gradlew lintDebug`) | Manifiesto, recursos y configuración | 1 error y 16 advertencias → **0 errores**, 15 advertencias aceptadas |
| 9 | Revisión del manifiesto del APK final | `aapt2 dump xmltree` | Versión, permisos y respaldo | versionCode 6, `allowBackup=false` (E-09) |
| 10 | **Regresión en Android** | `docs/auditoria/regresion-android.sh` (nueva) | Las demostraciones de v2.0, v2.1, v2.2 y v2.3 sobre el APK final, en el emulador | **4 de 4 demos pasan** (50 capturas) |
| 11 | Verificación del error de integración E-12 | Emulador (`verificar-e12`) | La ubicación actualizada en segundo plano ya no se marca como "Guardada" | **Pasa** |

**Regresión en Android** (prueba 10): las demostraciones grabadas de entregas anteriores, ejecutadas de nuevo sobre el APK 3.0.0 en el emulador (Pixel 7, Android 16). La API real v3.0.0 y la base de prueba se recrean antes de cada demo. Para aprobar, una demo debe terminar sola, sin errores y sin una captura de error.

| Demo | Qué recorre | Resultado |
|---|---|---|
| v2.0 · integración | Login, CRUD con foto de la galería, evaluación de una dieta, gráfica, edición, modo avión con un cambio sin conexión, reconexión y sincronización, eliminación y Perfil | **PASA**: 13 capturas, 127 s |
| v2.1 · geolocalización | Explicación del permiso, diálogo de Android rechazado y concedido, coordenadas y clima en Durango, ubicación apagada, Mazatlán | **PASA**: 8 capturas, 98 s |
| v2.2 · sensores | Modo traslado: reposo, camino, baches con vibración, curva (giroscopio), inclinación, resumen | **PASA**: 10 capturas, 93 s |
| v2.3 · reglas de contexto | 5 escenarios: en casa con clima ideal, con calor, sin internet, fuera de casa con y sin traslado, batería baja | **PASA**: 19 capturas, 220 s |

Las 4 demos pasan, con **50 capturas** en total. El registro está en `docs/auditoria/resultados/regresion-android.log`. La primera corrida falló por defectos de los propios scripts de prueba (E-14 y E-15), no de la app; se corrigieron y la regresión se repitió completa desde cero.

**Prueba 11 (E-12):** se abrió la app con una ubicación guardada, Mis cuyos la actualizó en segundo plano mediante las reglas de contexto y, en Entorno, "Tus coordenadas" ya no muestra la etiqueta "Guardadas" (`resultados/verificacion-e12-entorno.png`). Con el código anterior se mostraba siempre que hubiera una ubicación guardada al abrir la página.


Los casos de la API, uno por uno, con su resultado antes y después, están en `docs/auditoria/resultados/` (`api-antes.json` y `api-despues.json`).

## 3. Tabla de errores encontrados

| ID | Error | Dónde | Cómo se detectó | Gravedad |
|---|---|---|---|---|
| **E-01** | `query_id()` leía el `?id=` con `filter_input(INPUT_GET)`, que solo ve la URL original. Con cualquier servidor que no sea el `.htaccess` de Apache, `GET /cuyos/5` devolvía **la lista completa**, y editar o borrar por id respondía "Falta el parámetro id". Las pruebas anteriores no lo detectaban porque usaban **una copia parchada de la API** | `api/helpers.php` | Auditoría de la API: 8 de los 15 casos fallidos | **Alta**: la API dependía de Apache sin que nada lo dijera |
| **E-02** | El login **recortaba la contraseña** con `trim()`: `" 123456 "` entraba como `"123456"` | `api/login.php` | Caso "contraseña rodeada de espacios" | **Media** (seguridad) |
| **E-03** | Un `email` que no fuera texto (por ejemplo un arreglo) provocaba un **error 500** en vez de un 400 | `api/login.php` | Caso "email de tipo arreglo" | Baja |
| **E-04** | Lo mismo con el `name` del cuyo | `api/cuyos.php` | Caso "nombre de tipo arreglo" | Baja |
| **E-05** | Los tokens vencidos **nunca se borraban** de `user_tokens` | `api/login.php` | Caso "se borran los tokens vencidos" | Baja |
| **E-06** | `/health` respondía "ok" con una base de una **versión anterior**. La base `cuyo_app` instalada en el XAMPP del estudiante es de la v0.1 (sin la tabla `cuyos`) y la app fallaría después de conectarse | `api/health.php` | Revisión del entorno: `information_schema` | **Media** (integración) |
| **E-07** | Al probar el servidor en el login, la app siempre decía "La API no responde", aunque el servidor hubiera explicado el motivo | `pages/login/login.page.ts` | Revisión al corregir E-06 | Baja |
| **E-08** | **9 vulnerabilidades** en Angular 22.0.1 (3 altas y 6 moderadas: caché de `HttpTransferCache`, *sanitización* en *host bindings*, DoS en el router SSR) | `package.json` | `npm audit` | Media: las 3 altas afectan a SSR, que la app no usa, pero las librerías van dentro del APK |
| **E-09** | `android:allowBackup="true"`: el token de sesión y la cola de cambios sin conexión se copiaban al respaldo en la nube y a otro teléfono | `AndroidManifest.xml` | Revisión del manifiesto | **Media** (seguridad) |
| **E-10** | Ruta del SDK sin escapar en `local.properties` (`D:/Android`) | `android/local.properties` | Android Lint: error `PropertyEscape` | Baja (compilación) |
| **E-11** | Permisos declarados después de `<application>` | `AndroidManifest.xml` | Android Lint: `ManifestOrder` | Baja |
| **E-12** | **Error de integración (v2.1 + v2.3):** Entorno marcaba la ubicación como "Guardadas" (vieja) con una bandera fijada al abrir la página. Como las reglas de contexto actualizan el GPS en segundo plano, se veían coordenadas nuevas etiquetadas como viejas | `pages/location/location.page.ts` | Revisión de los puntos de integración | Baja (confunde al usuario) |
| **E-13** | **Error en las pruebas:** la prueba del historial por cuyo pasaba aunque el filtro no funcionara, porque solo había un cuyo con evaluaciones | `docs/auditoria/pruebas-api.py` | Al revisar por qué la prueba pasaba con E-01 presente | Media: una prueba que no puede fallar no prueba nada |
| **E-14** | **Error en las pruebas:** la demo de la v2.0 dependía de un historial de Pelusa que dejaban demos anteriores. Con una base recién creada fallaba al buscar la gráfica | `docs/v2/generar-demo-android.mjs` | Regresión en Android: falló en el paso 4 ("Gráfica de Pelusa"), con la app funcionando bien ("Todavía no has evaluado su dieta") | Baja: la demo solo funcionaba en un entorno concreto |
| **E-15** | **Error en las pruebas:** los scripts de demostración (1) fallaban al final si la grabación ya se había detenido sola (`pkill screenrecord` sin proceso) y (2) a veces no terminaban, porque la conexión de Playwright con el emulador quedaba abierta. En la primera corrida de la regresión, un script que no terminó **siguió corriendo en paralelo** con el siguiente sobre el mismo emulador | `docs/*/generar-demo-*.mjs` | Regresión en Android: procesos que seguían vivos (`Get-CimInstance Win32_Process`) y una captura de error con una hora anterior a la corrida | Media: dos pruebas sobre el mismo dispositivo invalidan el resultado |

## 4. Correcciones aplicadas

| ID | Corrección | Cómo se comprobó |
|---|---|---|
| E-01 | `query_id()` ahora lee `$_GET` con `filter_var`, así que funciona con Apache, con el servidor de PHP y con cualquier router. Además, la API de prueba ya no es una copia parchada: un router (`docs/auditoria/router-pruebas.php`) ejecuta **los archivos reales** de `api/` | 8 casos de la API que fallaban ahora pasan |
| E-02 | La contraseña ya no se recorta (el email sí) | Caso de la contraseña con espacios: 401 |
| E-03 · E-04 | Nueva función `body_string()`: si el campo no es texto, responde 400 *"El campo X debe ser texto"* | Casos de email y nombre como arreglo: 400 |
| E-05 | Al iniciar sesión se borran los tokens vencidos de ese usuario | Caso de los tokens vencidos: 0 en la tabla |
| E-06 | `/health` revisa en `information_schema` que existan las tablas y columnas actuales. Si falta alguna, responde **503** con *"La base de datos es de una versión anterior (falta cuyos.client_id). Importa sql/cuyo_app.sql en phpMyAdmin."* | Caso nuevo: se quita una columna en la base de prueba → 503; se restaura → 200 |
| E-07 | Si el servidor responde con un mensaje, el login lo muestra; si no hay respuesta, sigue el aviso de siempre | Lint y compilación; la lógica sigue el contrato de E-06 |
| E-08 | Angular 22.0.1 → **22.3.0** en los 12 paquetes `@angular/*`, con versiones exactas | `npm audit`: **0 vulnerabilidades**; 113 pruebas, lint y compilaciones correctos |
| E-09 | `allowBackup="false"`, `fullBackupContent="false"` y `data_extraction_rules.xml`, que excluye todo de la nube y de la copia entre teléfonos (Android 12+) | `aapt2` sobre el APK final: `allowBackup=false` |
| E-10 · E-11 | `sdk.dir=D\:/Android`; los permisos se movieron antes de `<application>` | Android Lint: **0 errores** |
| E-12 | "Guardadas" ahora depende de la **antigüedad real** de la lectura (más de 5 min) y muestra su hora | Emulador (§2, prueba 11): sin etiqueta tras la actualización en segundo plano |
| E-13 | La prueba crea un segundo cuyo con su propia evaluación y comprueba que el historial no las mezcle | Con la API v2.0.0 ahora **falla**: mezclaba los cuyos 3 y 4. Con la v3.0.0, pasa |
| E-14 | `pruebas-api.py --preparar --historial` crea por la API 4 evaluaciones de Pelusa, y el script de regresión lo usa antes de la demo de la v2.0 | Regresión en Android repetida (§2) |
| E-15 | El cierre de la grabación tolera que ya haya terminado, y cada script termina con `process.exit()`. El script de regresión tiene un **tiempo límite por demo**, que cuenta como **falla** (no como aprobada), y antes de repetir se comprobó que no quedara ningún proceso anterior | Regresión completa repetida desde cero (§2) |

## 5. Identificación de código generado con IA

**Todo el código del proyecto se generó con IA** (Claude, en Claude Code), a partir de las indicaciones del estudiante. Queda registrado de dos formas:
- **En git:** los 9 commits del repositorio llevan el *trailer* `Co-Authored-By: Claude Opus 5.5`, y los de esta entrega también.
- **En `BITACORA_IA.md`:** 12 sesiones, cada una con la petición del estudiante, lo que hizo la IA y los problemas encontrados.

El estudiante:
- definió los requisitos, el tema y las funciones;
- decidió entre las alternativas propuestas;
- revisó los resultados en el emulador.

Cada módulo tiene pruebas automáticas o una demostración grabada.

| Módulo | Archivos | Líneas (pruebas) | Versión · Sesión de la bitácora | Verificación |
|---|---|---|---|---|
| API REST (PHP) | 10 | 827 | v0.1 a v1.4 · Sesiones 1, 3, 5, 7, 8; auditada en v3.0 | 40 casos de `pruebas-api.py` |
| Base de datos (SQL) | 3 | 183 | v0.1 a v1.4 · Sesiones 1, 7, 8 | Se crea en cada prueba |
| Núcleo de la app (API, sesión, conexión, sincronización, interceptores) | 18 | 1,320 (451) | v1.0 a v1.3 · Sesiones 3, 5, 6, 7 | Vitest y demo v2.0 |
| Interfaces (modelos de datos) | 10 | 370 | Sesión 4 y siguientes | Compilación estricta de TypeScript |
| Servicios de negocio (cuyos, dieta, sesión, foto) | 5 | 264 (43) | v1.0 a v1.4 · Sesiones 3, 6, 8 | Vitest y demo v2.0 |
| Páginas v1.x (login, cuyos, formulario, detalle, evaluar, historial, perfil, pestañas) | 21 | 1,799 | v1.0 a v1.4 · Sesiones 3, 6, 7, 8 | Demo v2.0 |
| Componentes compartidos v1.x | 9 | 718 (104) | v1.3 · v1.4 · Sesiones 7, 8 | Vitest y demo v2.0 |
| Geolocalización y clima | 10 | 1,051 (170) | v2.1 · Sesión 10 | Vitest y demo v2.1 |
| Sensores: modo traslado | 9 | 1,034 (248) | v2.2 · Sesión 11 | Vitest y demo v2.2 |
| Reglas de contexto | 8 | 986 (227) | v2.3 · Sesión 12 | Vitest y demo v2.3 |
| Configuración y arranque (rutas, `app.component`, estilos globales) | 13 | 525 (28) | Todas las versiones | Compilación y lint |
| Scripts de evidencia y de auditoría (`docs/`) | 16 | ≈ 2,900 | Sesiones 6 a 13 | Se ejecutaron en esta auditoría |
| **Total** | **≈ 130** | **≈ 12,000 (≈ 1,270)** | | |

Lo que la IA **no** decidió sola, y quedó en manos del estudiante:
- el tema de la app y las funciones de cada entrega;
- los límites de las reglas (`LIMITS`), editables y documentados;
- usar Open-Meteo, sin clave ni datos personales;
- aceptar los riesgos de §9.

## 6. Ejemplo de código incorrecto sugerido por IA y cómo se corrigió

### El permiso de ubicación que se bloqueaba para siempre (v2.1, Sesión 10)

La primera versión de `LocationService` (generada por la IA el 16/11/2026) pedía el permiso así:

```ts
// CÓDIGO INCORRECTO (primera versión generada por la IA)
const status = await Geolocation.checkPermissions();
let state = toPermission(status.location);
if (state === 'prompt') {
  state = toPermission((await Geolocation.requestPermissions({ permissions: ['location'] })).location);
}
this.permission.set(state);
if (state === 'denied') {
  throw new LocationError('denied', MESSAGES.denied);
}
const position = await Geolocation.getCurrentPosition({ ... });

function toPermission(state: string): LocationPermission {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  return 'prompt'; // 'prompt' y 'prompt-with-rationale'
}
```

**Por qué está mal:** la IA supuso que `prompt-with-rationale` significa "todavía no se ha preguntado". En Android significa lo contrario: **"el usuario ya lo rechazó una vez"**.
1. El usuario toca **No permitir**.
2. Android responde `prompt-with-rationale`, y `toPermission` lo convierte en `'prompt'`.
3. Como no es `'denied'`, el código sigue con `getCurrentPosition()`.
4. El plugin pide el permiso **otra vez, enseguida**, con un segundo diálogo.
5. Si el usuario vuelve a decir que no, Android lo bloquea **para siempre** (`USER_FIXED`): la app ya no puede volver a pedirlo y solo se puede activar desde Ajustes.

Un solo "no" del usuario se convertía en un bloqueo permanente.

**Cómo se detectó:** en la prueba en el emulador. Tras una sola acción del usuario, `dumpsys package` mostraba el permiso marcado como `USER_FIXED`.

**Corrección (código actual):**

```ts
// CÓDIGO CORREGIDO (services/location.service.ts)
if (state !== 'granted') {
  // Lo que no sea "concedido" justo después del diálogo es un rechazo
  const answer = (await Geolocation.requestPermissions({ permissions: ['location'] })).location;
  state = answer === 'granted' ? 'granted' : 'denied';
}
this.permission.set(state);
if (state === 'denied') throw new LocationError('denied', MESSAGES.denied);

function toPermission(state: string): LocationPermission {
  if (state === 'granted') return 'granted';
  // 'prompt-with-rationale' = el usuario ya lo rechazó una vez (Android aún permite volver a pedirlo)
  if (state === 'denied' || state === 'prompt-with-rationale') return 'denied';
  return 'prompt';
}
```

**Prueba que lo protege:** `location.service.spec.ts`, *"si Android responde 'prompt-with-rationale' tras el diálogo, es un rechazo: no se pide otra vez"*. Comprueba que `requestPermissions` se llama **una sola vez** y que `getCurrentPosition` **no** se llama.

**Lección:** el código de la IA compilaba, pasaba el lint y parecía razonable. El error estaba en una suposición sobre cómo se comporta Android, y solo apareció al probarlo en un dispositivo.

### Otros errores de la IA corregidos durante el desarrollo

| Sesión | Código sugerido por la IA | Problema | Corrección |
|---|---|---|---|
| 10 · v2.1 | Clasificar los errores de ubicación buscando primero la palabra *"denied"* en el mensaje | El código `OS-PLUG-GLOC-0009` ("el usuario no quiso **activar** la ubicación") contiene *"denied"*, y se tomaba como un **permiso** rechazado | Clasificar primero por el código del error y solo después por el texto |
| 11 · v2.2 | Calcular la inclinación con la lectura cruda del acelerómetro | El nivel de burbuja saltaba a "Inclinada" con cada bache | Filtro pasa-bajos de 400 ms sobre la gravedad |
| 11 · v2.2 | Confiar en la documentación del plugin: *"orientation entrega grados por segundo"* | Son ángulos, no velocidades | Se comprobó en el emulador y se corrigió el comentario |
| 13 · v3.0 | `filter_input(INPUT_GET, ...)` en la API (v1.2) | E-01: no funciona fuera de Apache | `filter_var($_GET[...])` |
| 13 · v3.0 | `trim()` sobre la contraseña (v0.1) | E-02: acepta otra contraseña | Sin `trim()` en la contraseña |

## 7. Repositorio actualizado

- **Repositorio:** `github.com/angelarzu2003/cuyo-saludable`, rama `main`.
- **Este commit:** guarda todo lo hecho desde la v2.0.0: geolocalización (v2.1), sensores (v2.2), reglas de contexto (v2.3) y esta auditoría (v3.0). Tiene la etiqueta **`v3.0.0`**.
- **Historial:** junto a las etiquetas anteriores `v1.0.0`, `v1.2.0`, `v1.3.0`, `v1.4.0` y `v2.0.0`, el historial queda así:

| Commit | Versión | Contenido |
|---|---|---|
| `300c4c7` | v0.1 | Login y evaluador de dietas (PHP, MySQL e Ionic) |
| `4abd953` · `3c9e793` · `db040cb` · `a2341c3` | v1.0 | CRUD de cuyos, pestañas, manejo de errores, README y bitácora, interfaces |
| `d2915ef` | v1.2.0 | API REST con HttpClient y evidencias |
| `1151a80` | v1.3.0 | Información local y remota, sincronización y modo sin conexión |
| `3b83da4` | v1.4.0 | Foto del cuyo y gráfica interactiva |
| `1a183ec` | v2.0.0 | Integración de la Unidad II |
| este commit (`v3.0.0`) | v2.1 a v3.0 | Geolocalización, sensores, reglas de contexto, integración final y auditoría |

**Contenido del repositorio:**
- el código de la app y de la API;
- el SQL;
- los documentos de cada entrega (`*.md`), con sus capturas, videos y scripts en `docs/`;
- las pruebas de esta auditoría (`docs/auditoria/`): la batería de la API, el router de pruebas, la regresión en Android y los resultados reales de cada herramienta.

**No se suben:** `node_modules`, las compilaciones de Android ni `local.properties` (rutas de esta PC), porque están en `.gitignore`.

**Cómo repetir la auditoría:**
```bash
python docs/auditoria/pruebas-api.py --preparar                                     # base cuyo_app_test
CUYO_DB_NAME=cuyo_app_test php -S 127.0.0.1:8099 docs/auditoria/router-pruebas.php   # API real
API_URL=http://127.0.0.1:8099/proyecto/api python docs/auditoria/pruebas-api.py resultado.json
cd ionic-app && npx ng test --watch=false && npx ng lint && npm audit --omit=dev
```

## 8. APK preliminar

- **Archivo:** `cuyo-saludable-v3.0.0.apk` (versionCode 6, versionName 3.0.0).
- **Tipo:** APK de depuración (*debug*), firmado con la clave de desarrollo de Android Studio. Sirve para instalarlo y probarlo en cualquier teléfono Android 7 o superior, pero **no para publicarlo en Google Play**: para eso se necesita una compilación *release* firmada con una clave propia. Por eso es "preliminar".
- **Instalación:** copiarlo al teléfono y abrirlo (permitir "instalar apps desconocidas"), o `adb install cuyo-saludable-v3.0.0.apk`. En el login, en **"Servidor: …"**, escribir la IP de la PC con XAMPP.
- **Antes de usarlo con el XAMPP del estudiante:** importar `sql/cuyo_app.sql` en phpMyAdmin, porque la base instalada es de la v0.1 (E-06). Ahora `/health` lo avisa.

## 9. Riesgos conocidos y aceptados

| Riesgo | Por qué se acepta en esta versión | Qué haría falta para producción |
|---|---|---|
| Tráfico **http** sin cifrar (`cleartext: true`) | La API corre en XAMPP en la red local, sin certificado | Servidor con **https** y quitar `cleartext` |
| Token de sesión en el almacenamiento del WebView | No hay otro almacenamiento seguro en una app web; ya no se respalda (E-09) | Guardarlo en el almacén seguro del sistema (Keystore) con un plugin nativo |
| Sin límite de intentos de login | Uso escolar con usuarios de prueba | Limitar los intentos por IP y por cuenta |
| CORS abierto (`*`) | La app y las pruebas web se sirven desde orígenes distintos; la API no usa cookies | Limitarlo al dominio de la app |
| 15 advertencias de Android Lint | Recursos de la plantilla de Capacitor sin usar, íconos monocromáticos y versiones nuevas opcionales de Gradle y AppCompat | Limpiar la plantilla y actualizar las dependencias de Android |
| APK de depuración | Es preliminar | Compilación *release* firmada |
