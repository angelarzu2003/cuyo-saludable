# Multimedia e interacción gráfica — Cuyo Saludable v1.4.0

Se agregaron dos elementos relacionados con el proyecto:

1. **Foto de cada cuyo (cámara y galería).** Con el plugin oficial `@capacitor/camera` el usuario toma la foto con la cámara o la elige de la galería. La app la recorta, la comprime, la guarda en MySQL y la muestra en la lista, en la ficha y en un visor a pantalla completa. También funciona sin conexión.
2. **Gráfica interactiva de la evolución de la dieta.** En la ficha de cada cuyo, una gráfica SVG animada muestra el puntaje de sus evaluaciones con franjas de color por nivel de salud. Al tocar un punto aparece su detalle y un acceso a esa evaluación.

| Requisito | Dónde se cumple | Evidencia |
|---|---|---|
| **Funcionalidad integrada en la aplicación** | Formulario del cuyo (foto), ficha (foto ampliable + gráfica), lista (avatar). Código en `services/photo.service.ts`, `shared/score-chart.component.ts`, `api/cuyos.php` | [§1](#1-funcionalidad) · [§2](#2-cómo-funciona) |
| **Interfaz Ionic responsiva** | Componentes Ionic (`ion-action-sheet`, `ion-modal`, `ion-button`…). Gráfica escalable (`viewBox`). Ficha en 2 columnas desde 768 px | [§3](#3-interfaz-responsiva) |
| **Evidencia en dispositivo/emulador** | APK instalado en el emulador Android (Pixel 7, Android 16): cámara nativa, galería nativa, gráfica | [§4](#4-evidencia-en-el-emulador-android) · `docs/multimedia/capturas-android/` |
| **Código fuente** | Repositorio Git (el `.rar` incluye el historial), proyecto Android en `ionic-app/android/` | [§6](#6-código-fuente-y-apk) |
| **Video corto** | [`docs/multimedia/video/demo-multimedia-android.mp4`](docs/multimedia/video/demo-multimedia-android.mp4), 1 min 39 s, grabado en el emulador | [§5](#5-video) |
| **Registro del proceso seguido con IA** | [`BITACORA_IA.md`](BITACORA_IA.md), Sesión 8 | Bitácora |

---

## 1. Funcionalidad

### Foto del cuyo

| Paso | Qué ve el usuario |
|---|---|
| 1 | En **Nuevo cuyo** o **Editar cuyo** toca el círculo con la insignia de cámara |
| 2 | Un menú de Ionic (`ion-action-sheet`) ofrece **Tomar foto**, **Elegir de la galería** y, si ya hay foto, **Quitar foto** |
| 3 | **Celular (APK):** se abre la cámara o el selector de fotos de Android. **Navegador:** se abre la cámara web (componente `pwa-camera-modal`) o el selector de archivos |
| 4 | La foto aparece con una animación en el formulario, ya recortada en cuadrado |
| 5 | Al **Guardar**, la foto se envía a la API y se guarda en MySQL |
| 6 | En la ficha, tocar la foto la abre en un **visor a pantalla completa** (`ion-modal`) |

### Gráfica de evolución

- Muestra las últimas **10 evaluaciones**, de la más antigua a la más reciente.
- **Franjas de fondo** con los mismos umbrales que usa el backend: peligro < 35 ≤ regular < 60 ≤ buena < 85 ≤ excelente. Cada punto lleva el color de su nivel.
- **Resumen:** promedio, mejor puntaje y tendencia (último − primero, ▲ o ▼).
- **Animación:** la línea se "dibuja" (`stroke-dashoffset`), el área se desvanece y los puntos aparecen uno tras otro.
- **Interacción:** tocar un punto (área táctil de 28 px) lo resalta, traza una guía vertical y muestra fecha, puntaje, nivel y el botón **Ver**, que abre esa evaluación. También funciona con teclado (Tab + Enter).

## 2. Cómo funciona

```mermaid
flowchart TB
    U([Toca la foto]) --> M[ion-action-sheet]
    M -->|Tomar foto| C["Camera.takePhoto()<br/>Android: cámara nativa<br/>Web: pwa-camera-modal"]
    M -->|Galería| G["Camera.chooseFromGallery()<br/>Android: selector de fotos<br/>Web: selector de archivos"]
    C --> P["PhotoService.process()<br/>recorte cuadrado 480×480<br/>JPEG 82 % (~40 KB)"]
    G --> P
    P --> F[Vista previa en el formulario]
    F -->|Guardar| S["SyncService.run()<br/>PUT/POST /cuyos { …, photo }"]
    S -->|en línea| API["API PHP<br/>valida tipo y tamaño"] --> DB[(MySQL<br/>MEDIUMBLOB)]
    S -->|sin conexión| Q[(Cola local)] -. al reconectar .-> API
```

```ts
// services/photo.service.ts — recorte al centro y compresión antes de enviarla
private async process(media: MediaResult): Promise<string> {
  const image = await loadImage(media.webPath ?? `data:image/jpeg;base64,${media.thumbnail}`);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_SIZE; // 480
  canvas.getContext('2d')!.drawImage(image,
    (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY); // 0.82
}
```

| Decisión | Por qué |
|---|---|
| `@capacitor/camera` 8 (`takePhoto` / `chooseFromGallery`) | Plugin oficial de Ionic: el mismo código abre la cámara nativa en Android y la cámara web en el navegador. No pide permisos extra (usa el *intent* de cámara y el selector de fotos del sistema) |
| Recortar y comprimir en el dispositivo | Una foto de celular pesa varios MB; recortada a 480×480 pesa ~40 KB. Viaja rápido, cabe en la copia local y la cola offline la soporta |
| Foto como *data URL* dentro del JSON del cuyo | Se guarda en la caché junto con los demás datos, así **se ve sin conexión** sin lógica adicional |
| `photo` opcional al editar | Si el usuario no cambió la foto, no se reenvía (la API solo la actualiza si el campo viene). `null` la quita |
| Backend: `getimagesizefromstring` + tipo MIME + 512 KB | No basta con la extensión: se verifica que los bytes sean una imagen JPG, PNG o WEBP real |
| Gráfica en SVG propio, sin librerías | Pesa unos KB, se escala a cualquier ancho y permite animaciones CSS e interacción por punto. La geometría está en una función pura (`buildScoreChart`) con pruebas |

**Cambios en la API (v1.4.0):** `POST /cuyos` y `PUT /cuyos/{id}` aceptan `photo` (*data URL*). Todas las respuestas de cuyos incluyen `photo` (*data URL* o `null`). Nuevas columnas `cuyos.photo` (MEDIUMBLOB) y `cuyos.photo_type`. Están en [`sql/cuyo_app.sql`](sql/cuyo_app.sql); para conservar tus datos usa [`sql/migracion_v1.4.0.sql`](sql/migracion_v1.4.0.sql).

**Integración con la sincronización (v1.3):** una foto tomada sin conexión entra en la cola como cualquier cambio y se sube al reconectar. Si se edita varias veces el mismo cuyo offline, las ediciones se unen y la foto nueva se conserva.

**Extra:** en el login se agregó **"Servidor: …"** para configurar la URL de la API antes de iniciar sesión. Sin esto, el APK recién instalado no podía entrar, porque esa opción solo estaba en Perfil.

## 3. Interfaz responsiva

| Celular (Pixel 7) | Tableta horizontal (1024 px) | PC (1440 px) |
|:--:|:--:|:--:|
| ![](docs/multimedia/capturas-web/09-detalle-con-foto.png) | ![](docs/multimedia/capturas-web/14-tableta.png) | ![](docs/multimedia/capturas-web/15-pc.png) |

- **Celular:** una columna (ficha → gráfica → historial). La gráfica ocupa todo el ancho y sus puntos tienen área táctil amplia.
- **Tableta o PC (≥ 768 px):** dos columnas. La ficha queda fija a la izquierda y la gráfica y el historial a la derecha (CSS Grid en `cuyo-detail.page.scss`). El contenido se centra con ancho máximo.
- La gráfica usa `viewBox` y `width: 100%`: se redibuja nítida a cualquier tamaño.

Capturas en el navegador (Edge emulando un Pixel 7 táctil, con la cámara web simulada transmitiendo una ilustración del cuyo):

| Gráfica animada | Punto tocado | Menú de foto | Cámara web | Foto en el formulario |
|:--:|:--:|:--:|:--:|:--:|
| ![](docs/multimedia/capturas-web/01-grafica-evolucion.png) | ![](docs/multimedia/capturas-web/02-grafica-punto-tocado.png) | ![](docs/multimedia/capturas-web/05-menu-foto.png) | ![](docs/multimedia/capturas-web/06-camara-web.png) | ![](docs/multimedia/capturas-web/08-formulario-con-foto.png) |

| Visor de la foto | Foto de la galería | Lista con fotos | Sin conexión: foto y gráfica desde la copia local |
|:--:|:--:|:--:|:--:|
| ![](docs/multimedia/capturas-web/10-visor-foto.png) | ![](docs/multimedia/capturas-web/11-galeria-foto-elegida.png) | ![](docs/multimedia/capturas-web/12-lista-con-fotos.png) | ![](docs/multimedia/capturas-web/13-sin-conexion-foto-y-grafica.png) |

## 4. Evidencia en el emulador Android

APK de depuración instalado en el emulador de Android Studio (**Pixel 7, Android 16 / API 36**). La API corre en la PC y el emulador la ve como `http://10.0.2.2/…`.

| APK en el emulador | Gráfica | Punto tocado | Menú de foto |
|:--:|:--:|:--:|:--:|
| ![](docs/multimedia/capturas-android/01-apk-login.png) | ![](docs/multimedia/capturas-android/02-apk-grafica.png) | ![](docs/multimedia/capturas-android/03-apk-grafica-punto.png) | ![](docs/multimedia/capturas-android/04-apk-menu-foto.png) |

| Cámara nativa | Foto de la cámara | Galería del sistema | Foto de la galería |
|:--:|:--:|:--:|:--:|
| ![](docs/multimedia/capturas-android/05-apk-camara-nativa.png) | ![](docs/multimedia/capturas-android/06-apk-foto-camara.png) | ![](docs/multimedia/capturas-android/07-apk-galeria-nativa.png) | ![](docs/multimedia/capturas-android/08-apk-foto-galeria.png) |

| Ficha con foto y gráfica | Visor | Lista |
|:--:|:--:|:--:|
| ![](docs/multimedia/capturas-android/09-apk-detalle-foto.png) | ![](docs/multimedia/capturas-android/10-apk-visor-foto.png) | ![](docs/multimedia/capturas-android/11-apk-lista.png) |

> La cámara del emulador muestra la **escena virtual** de Android Studio (por eso se ve una casita en píxeles). En un celular real es la cámara del teléfono. La imagen de la galería es una ilustración del cuyo copiada al emulador con `adb push`.

## 5. Video

**Video:** [`docs/multimedia/video/demo-multimedia-android.mp4`](docs/multimedia/video/demo-multimedia-android.mp4) (1 min 39 s, grabado con `adb shell screenrecord` en el emulador; los círculos blancos son los toques).

Recorrido: configurar el servidor en el login → iniciar sesión → ficha de Pelusa con la gráfica animada → tocar puntos → editar → **Tomar foto** con la cámara nativa → **Elegir de la galería** → guardar → visor a pantalla completa → lista con la foto.

## 6. Código fuente y APK

| Archivo | Contenido |
|---|---|
| `ionic-app/src/app/services/photo.service.ts` | Cámara, galería, recorte y compresión |
| `ionic-app/src/app/shared/score-chart.component.ts` | Gráfica SVG interactiva y `buildScoreChart()` |
| `ionic-app/src/app/pages/cuyo-form/` | Selector de foto con `ion-action-sheet` |
| `ionic-app/src/app/pages/cuyo-detail/` | Foto ampliable, gráfica y diseño en 2 columnas |
| `ionic-app/src/main.ts` | Registro de `@ionic/pwa-elements` (cámara en el navegador) |
| `ionic-app/android/` | Proyecto nativo de Capacitor (Android) |
| `api/cuyos.php`, `api/helpers.php` | Validación y almacenamiento de la foto |
| `docs/multimedia/*.mjs` | Scripts que generan las capturas (navegador y emulador), el video y las ilustraciones de prueba |

Generar el APK (requiere Android Studio / Android SDK):

```bash
cd ionic-app
npm install
npm run build:mobile                 # compila con base "/" y copia a android/
cd android && ./gradlew assembleDebug  # -> app/build/outputs/apk/debug/app-debug.apk
```

En el celular, en el login toca **Servidor** y escribe la IP de la PC con XAMPP, ej. `http://192.168.1.50/proyecto/api`.

## Verificación

| Prueba | Resultado |
|---|---|
| Pruebas unitarias (Vitest) | 8 archivos, **48 pruebas aprobadas**. Nuevas: `buildScoreChart` (orden, escala, estadísticas, 1 punto, máximo 10), interacción de la gráfica (tocar un punto muestra su detalle), `PhotoService` (opciones de cámara, cancelar = sin error, permiso denegado) y la cola que conserva la foto al unir ediciones |
| `ng lint` · `php -l` | Sin errores |
| API con `curl`/Python | Foto JPG → 200; editar sin `photo` la conserva; texto disfrazado de PNG → 400; JPG declarado como PNG → 400; > 512 KB → 400; `photo: null` la quita |
| Recorrido en el navegador (15 capturas) | Cámara web, galería, visor, gráfica, modo sin conexión y 3 tamaños de pantalla. 0 errores de JavaScript |
| Recorrido en el emulador Android (11 capturas + video) | APK instalado; cámara nativa, selector de fotos del sistema, guardado en el servidor, visor y gráfica |

### Limitaciones

- Las fotos viajan dentro del JSON de los cuyos (~40 KB cada una). Con muchos cuyos convendría servirlas como archivos aparte.
- En el navegador, la cámara web necesita **https** o **localhost** (regla de los navegadores). En el APK no hay esa restricción.
