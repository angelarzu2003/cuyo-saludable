# Geolocalización real — Cuyo Saludable v2.1.0

La app obtiene la **ubicación real del dispositivo** (GPS / red en Android, `navigator.geolocation` en el navegador) con el plugin oficial **`@capacitor/geolocation`** y la usa para una funcionalidad del proyecto: **el clima donde viven los cuyos y el riesgo que representa para su salud**.

Los cuyos no sudan: toleran mal el calor (golpe de calor desde unos 27–28 °C, peor con humedad alta) y también el frío y las corrientes de aire. La temperatura ideal es de 18 a 24 °C. Con la ubicación, la app consulta el clima de ese punto y da recomendaciones concretas.

| Requisito | Dónde se cumple | Evidencia |
|---|---|---|
| **Solicitud adecuada de permisos** | Explicación previa en la app → diálogo real de Android → permiso solo "mientras la app está en uso" | §1 · capturas 01, 02 |
| **Obtención de latitud y longitud** | `LocationService.getCurrentPosition()` (alta precisión, tiempo límite de 15 s) | §2 · capturas 04, 07 |
| **Visualización de coordenadas** | Latitud y longitud en decimal y en grados-minutos-segundos, precisión, altitud, hora y mapa | §3 · capturas 04, 07 |
| **Funcionalidad basada en ubicación** | Clima local (Open-Meteo) y evaluación de riesgo de calor o frío para los cuyos, con recomendaciones | §4 · capturas 05, 08 |
| **Manejo de errores / permisos rechazados** | Permiso rechazado, ubicación apagada, tiempo agotado, sin señal y clima sin internet, cada uno con su mensaje y su solución | §5 · capturas 03, 06 |
| **Captura o video desde dispositivo** | APK en el emulador Android 16 (Pixel 7), con GPS simulado en Durango y Mazatlán | §6 · 8 capturas y video de 1 min 57 s |

---

## 1. Solicitud adecuada de permisos

La app sigue las recomendaciones de Android para pedir permisos sensibles:

1. **No pide el permiso al abrir la app**, sino cuando el usuario entra a **Entorno** y toca el botón.
2. **Antes del diálogo del sistema explica para qué** se usa la ubicación:
   - consultar el clima donde viven los cuyos y avisar si hay riesgo de calor o frío;
   - la ubicación no se envía al servidor de la app, solo se guarda en el dispositivo;
   - se puede quitar el permiso cuando se quiera.
3. **Pide solo lo necesario:** ubicación mientras la app está en uso, sin ubicación en segundo plano.
4. **Muestra el estado del permiso** en todo momento: *Sin solicitar*, *Concedido* o *Rechazado*.

En Android se declaran los permisos en `AndroidManifest.xml` y se piden en tiempo de ejecución:

```xml
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-feature android:name="android.hardware.location.gps" android:required="false" />
```

```ts
// services/location.service.ts
const status = await Geolocation.checkPermissions();
let state = toPermission(status.location);
if (state !== 'granted') {
  // Lo que no sea "concedido" justo después del diálogo es un rechazo
  const answer = (await Geolocation.requestPermissions({ permissions: ['location'] })).location;
  state = answer === 'granted' ? 'granted' : 'denied';
}
if (state === 'denied') throw new LocationError('denied', 'No diste permiso para usar tu ubicación.');
```

| Explicación previa | Diálogo real de Android |
|:--:|:--:|
| ![](docs/geolocalizacion/capturas/01-explicacion-permiso.png) | ![](docs/geolocalizacion/capturas/02-dialogo-permiso-android.png) |

## 2. Obtención de latitud y longitud

```ts
const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
const point: GeoPoint = {
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  accuracy: position.coords.accuracy,   // metros
  altitude: position.coords.altitude ?? null,
  timestamp: position.timestamp,
};
```

- `enableHighAccuracy: true` usa el GPS cuando está disponible.
- `timeout: 15000`: si en 15 s no hay posición, se informa al usuario en lugar de esperar para siempre.
- `maximumAge: 30000` acepta una lectura de hasta 30 s para responder más rápido.
- La última ubicación se guarda en el dispositivo (`localStorage`), así se puede mostrar aunque luego falle la lectura.

## 3. Visualización de coordenadas

| Dato | Ejemplo (Durango) |
|---|---|
| Latitud (decimal) | `24.027698` |
| Longitud (decimal) | `-104.653198` |
| Grados, minutos y segundos | `24° 1' 39.7" N` · `104° 39' 11.5" O` |
| Precisión | ± 5 m |
| Altitud y hora de la lectura | 5 m · 16/11/2026 09:17:26 |

Debajo aparece un **mapa** con el punto exacto y el círculo de precisión. Se arma con teselas de OpenStreetMap y la proyección Web Mercator, sin librerías externas (`shared/location-map.component.ts`).

| Durango | Mazatlán (el teléfono "viajó") |
|:--:|:--:|
| ![](docs/geolocalizacion/capturas/04-coordenadas-durango.png) | ![](docs/geolocalizacion/capturas/07-coordenadas-mazatlan.png) |

## 4. Funcionalidad basada en ubicación: clima para tus cuyos

Con las coordenadas se consulta el clima actual y el del día en **Open-Meteo** (API pública, sin clave): temperatura, sensación térmica, humedad, máxima y mínima. Con eso se evalúa el riesgo para los cuyos:

| Nivel | Temperatura que siente el cuyo | Qué recomienda la app |
|---|---|---|
| **Frío** | menos de 12 °C | Llevarlo al interior, heno abundante para abrigarse, revisar que el agua no esté helada |
| **Fresco** | 12 a 17 °C | Heno extra en su casita, evitar corrientes y piso frío |
| **Ideal** | 18 a 24 °C | Rutina normal |
| **Calor** | 25 a 27 °C | Jaula a la sombra, bebedero lleno, botella congelada envuelta en una toalla |
| **Peligro** | 28 °C o más | Lugar fresco y ventilado, agua fresca y verduras con agua, veterinario si respira rápido o está decaído |

- **Humedad:** si es de 70 % o más y hace 24 °C o más, se suman 2 °C, porque al cuyo le cuesta más eliminar el calor.
- **Aviso del día:** si la máxima de hoy llegará a 28 °C o la mínima bajará a 10 °C, la app avisa aunque ahora el clima esté bien.

En la demostración: en **Durango** (10 °C por la mañana) la app indica *Frío: riesgo para tu cuyo*. En **Mazatlán** indica *Temperatura ideal*, pero avisa que la máxima llegará a 30 °C.

| Durango: frío | Mazatlán: ideal, con aviso de calor por la tarde |
|:--:|:--:|
| ![](docs/geolocalizacion/capturas/05-clima-durango.png) | ![](docs/geolocalizacion/capturas/08-clima-mazatlan.png) |

**Privacidad:** la consulta del clima usa un cliente HTTP sin los interceptores de la app. Así el token de nuestra API no se envía a un servicio externo y un fallo de Open-Meteo no se confunde con "nuestro servidor no responde". A Open-Meteo solo se envían la latitud y la longitud redondeadas a 4 decimales.

## 5. Manejo de errores y permisos rechazados

Los errores del plugin (Android: códigos `OS-PLUG-GLOC-XXXX`; navegador: códigos 1, 2 y 3) se traducen a cuatro casos. Cada uno tiene su mensaje y su solución:

| Caso | Cómo se detecta | Qué ve el usuario |
|---|---|---|
| **Permiso rechazado** | `OS-PLUG-GLOC-0003` · navegador `1` · respuesta del diálogo distinta de "concedido" | "No diste permiso para usar tu ubicación" + pasos para activarlo en *Ajustes → Apps → Cuyo Saludable → Permisos → Ubicación* + "Intentar de nuevo" |
| **Ubicación apagada** | `OS-PLUG-GLOC-0007`, `0009`, `0016`, `0017` | "La ubicación del dispositivo está desactivada" + cómo activarla desde los ajustes rápidos |
| **Tiempo agotado** | `OS-PLUG-GLOC-0010` · navegador `3` | "No se pudo obtener la ubicación a tiempo. Intenta de nuevo, de preferencia al aire libre" |
| **Sin posición** | cualquier otro error | "No se pudo obtener la ubicación en este momento" |
| **Clima sin internet** | la consulta a Open-Meteo falla | Las coordenadas sí se muestran; el clima muestra el último consultado con su fecha, o un aviso |

En todos los casos, si hay una ubicación guardada se sigue mostrando ("Mientras tanto se muestra la última ubicación guardada").

| Permiso rechazado | Ubicación del teléfono apagada |
|:--:|:--:|
| ![](docs/geolocalizacion/capturas/03-permiso-rechazado.png) | ![](docs/geolocalizacion/capturas/06-ubicacion-desactivada.png) |

**Un caso que se corrigió durante las pruebas:** tras un primer rechazo, Android no responde `denied` sino `prompt-with-rationale` ("todavía se puede volver a pedir"). La primera versión lo tomaba como "aún no se ha pedido", seguía con `getCurrentPosition()` y el plugin mostraba un **segundo diálogo** inmediatamente. Un segundo "No permitir" bloquea el permiso para siempre. Ahora cualquier respuesta distinta de "concedido" justo después del diálogo se trata como rechazo, y el reintento queda en manos del usuario.

## 6. Evidencia en el dispositivo

APK `2.1.0` instalado en el **emulador de Android Studio (Pixel 7, Android 16)**. La posición del GPS se fija con `adb emu geo fix` (primero Durango, luego Mazatlán) y la ubicación del teléfono se apaga y enciende con `cmd location set-location-enabled`. El clima mostrado es el **real** de cada ciudad en el momento de la prueba.

**Video:** `docs/geolocalizacion/video/demo-geolocalizacion.mp4` (1 min 57 s; los círculos blancos son los toques). Recorrido:

1. Login.
2. Pestaña **Entorno** con la explicación previa.
3. Diálogo de Android y **No permitir**.
4. Mensaje de error con los pasos.
5. **Intentar de nuevo** y **Permitir mientras la app está en uso**.
6. Coordenadas, mapa y clima de Durango.
7. Ubicación del teléfono apagada y su mensaje.
8. Se enciende, el teléfono pasa a Mazatlán, y coordenadas y clima se actualizan.

El script que hizo las capturas y el video está en `docs/geolocalizacion/generar-demo-geolocalizacion.mjs`.

## Archivos

| Archivo | Contenido |
|---|---|
| `ionic-app/src/app/services/location.service.ts` | Permisos, lectura de la ubicación y traducción de errores |
| `ionic-app/src/app/services/weather.service.ts` | Clima con Open-Meteo (sin interceptores) |
| `ionic-app/src/app/shared/climate.ts` | Niveles de riesgo, recomendaciones y formato de coordenadas |
| `ionic-app/src/app/shared/location-map.component.ts` | Mapa con marcador y círculo de precisión |
| `ionic-app/src/app/pages/location/` | Pestaña **Entorno** |
| `ionic-app/android/app/src/main/AndroidManifest.xml` | Permisos de ubicación |

## Verificación

| Prueba | Resultado |
|---|---|
| Pruebas unitarias (Vitest) | 11 archivos, **71 pruebas aprobadas**. Nuevas: niveles de clima y sus límites, efecto de la humedad, avisos del día, grados-minutos-segundos, flujo de permisos (pedir, conceder, rechazar, rechazo previo, `prompt-with-rationale`, ubicación apagada), traducción de 8 códigos de error y geometría del mapa (verificada con la fórmula de la wiki de OpenStreetMap) |
| `ng lint` · `ng build` · `gradlew assembleDebug` | Sin errores ni advertencias |
| Recorrido en el emulador | 8 pasos completos con video, incluidos el rechazo del permiso y la ubicación apagada |
