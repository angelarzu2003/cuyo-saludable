# Sensores del dispositivo — Cuyo Saludable v2.2.0

La app lee los **sensores de movimiento del teléfono** con el plugin oficial **`@capacitor/motion`**: el acelerómetro, el giroscopio y la orientación. También usa el **vibrador** con **`@capacitor/haptics`** para avisar. Con estos datos se construyó el **modo traslado**, una funcionalidad útil para los dueños de cuyos.

Llevar a un cuyo al veterinario es una de las situaciones que más lo estresan: los golpes y los movimientos bruscos lo asustan, y si la transportadora va inclinada resbala dentro de ella. Con el teléfono acostado sobre la transportadora, la app mide en tiempo real las sacudidas del viaje y si la transportadora va nivelada. Además, vibra en cada sacudida fuerte. Al terminar, califica el traslado y da recomendaciones.

| Requisito | Dónde se cumple | Evidencia |
|---|---|---|
| **Aplicación leyendo el sensor** | Pestaña **Traslado**: lectura continua de `devicemotion` (unas 63 veces por segundo) y de `deviceorientation` | §1 · capturas 01, 02 |
| **Datos mostrados en pantalla** | Intensidad y nivel en vivo, gráfica de los últimos 8 s, tabla con los 3 ejes de cada sensor, nivel de burbuja, resumen del traslado | §2 · capturas 02 a 09 |
| **Explicación del evento o información obtenida** | Qué entrega cada evento, en qué unidades, y cómo la app lo convierte en sacudidas, inclinación y una calificación. También se explica dentro de la app | §3 · capturas 07, 10 |
| **Código** | `MotionService`, cálculos en `shared/motion.ts`, gráfica, nivel de burbuja y página, con 18 pruebas nuevas | §4 |
| **Video de funcionamiento en dispositivo** | APK en el emulador Android 16 (Pixel 7) con los sensores virtuales controlados desde la consola | §5 · video de 1 min 22 s |
| **Prompt para investigar la API y validación posterior** | Prompt de investigación, lo que respondió la IA y 11 afirmaciones comprobadas una por una | §6 |

---

## 1. La aplicación leyendo el sensor

El usuario abre la pestaña **Traslado** y toca **Iniciar traslado**. A partir de ese momento la app se suscribe a dos eventos del plugin:

```ts
// services/motion.service.ts
this.handles = await Promise.all([
  Motion.addListener('accel', (event) => this.handleMotion(event)),             // devicemotion
  Motion.addListener('orientation', (event) => this.handleOrientation(event)),  // deviceorientation
]);
```

- El sensor entrega una lectura cada **16 ms** (unas 63 por segundo). La app procesa **todas** para no perder ningún golpe, pero solo **redibuja la pantalla 10 veces por segundo**, con el valor más alto de cada intervalo: así ningún pico se pierde y la app no se pone lenta.
- Mientras se lee el sensor, la pestaña muestra un punto rojo, y la tarjeta, la etiqueta **EN VIVO**.
- Al tocar **Terminar traslado** se eliminan los dos *listeners* (`handle.remove()`) para no gastar batería, y se guarda el resumen.

**Permisos y requisitos de cada plataforma:**

| Plataforma | ¿Pide permiso? | Qué hace la app |
|---|---|---|
| **Android** (APK) | No: los sensores de movimiento no son un permiso peligroso | Lee directamente. El permiso `VIBRATE` lo agrega el plugin de vibración y no muestra diálogo |
| **iPhone** (iOS 13 o superior) | Sí: `DeviceMotionEvent.requestPermission()`, solo desde un toque del usuario | Lo pide al tocar *Iniciar traslado*. Si se rechaza, explica cómo activarlo |
| **Navegador** | Solo funciona en un contexto seguro (`https` o `localhost`) | Si la página se abre con `http://IP`, avisa que se necesita https o la app instalada |
| **PC sin acelerómetro** | — | Si en 3 s no llega ninguna lectura válida, avisa que el dispositivo no tiene el sensor |

| Pestaña Traslado antes de empezar | Leyendo el sensor (teléfono quieto) |
|:--:|:--:|
| ![](docs/sensores/capturas/01-modo-traslado.png) | ![](docs/sensores/capturas/02-lectura-en-reposo.png) |

## 2. Datos mostrados en pantalla

| Tarjeta | Qué muestra | Se actualiza |
|---|---|---|
| **Movimiento** | Nivel (*En calma*, *En movimiento*, *Sacudida*), intensidad en m/s² y gráfica de los últimos 8 segundos con las líneas límite | 10 veces por segundo |
| **Traslado en curso** | Duración, sacudidas contadas, intensidad máxima y porcentaje del tiempo en calma | 10 veces por segundo |
| **Nivel de la transportadora** | Nivel de burbuja y grados de inclinación: *Nivelada* o *Inclinada: tu cuyo puede resbalar* | 10 veces por segundo |
| **Datos de los sensores** | Los 3 ejes del acelerómetro (con y sin gravedad), del giroscopio y de la orientación, las lecturas por segundo y el total de lecturas | 10 veces por segundo |
| **Resumen** (al terminar) | Calificación del traslado y recomendaciones para el cuyo | Al terminar |

| En camino: la vibración del auto | Un bache: sacudida (el teléfono vibra) |
|:--:|:--:|
| ![](docs/sensores/capturas/03-camino.png) | ![](docs/sensores/capturas/04-sacudida.png) |

| Curva: giroscopio y aceleración lateral | Resumen al terminar |
|:--:|:--:|
| ![](docs/sensores/capturas/06-curva-giroscopio.png) | ![](docs/sensores/capturas/09-resumen-traslado.png) |

## 3. Explicación del evento y de la información obtenida

### Los ejes del teléfono

Los sensores miden en tres ejes fijos al teléfono, no a la Tierra:

- **X:** de izquierda a derecha de la pantalla.
- **Y:** de abajo hacia arriba de la pantalla.
- **Z:** sale de la pantalla hacia el usuario.

Con el teléfono acostado boca arriba sobre una mesa, la gravedad queda toda en el eje Z.

### Evento `devicemotion` (plugin: `accel`)

| Dato | Unidad | Qué significa | Ejemplo en reposo |
|---|---|---|---|
| `accelerationIncludingGravity` | m/s² | Lo que mide el acelerómetro: el movimiento **más** la gravedad. En reposo no marca 0, sino 9.81 en el eje que apunta hacia arriba | `0.00, 0.00, 9.80` |
| `acceleration` | m/s² | El movimiento **sin** la gravedad (aceleración lineal). En reposo es 0; sube con un bache, un frenón o un arranque | `0.00, 0.00, 0.00` |
| `rotationRate` | grados por segundo | El giroscopio: qué tan rápido gira el teléfono alrededor de cada eje. En una curva sube el giro sobre Z | `0.0, 0.0, 0.0` |
| `interval` | milisegundos | Cada cuánto llega una lectura | `16` (63 por segundo) |

### Evento `deviceorientation` (plugin: `orientation`)

| Dato | Rango | Qué significa |
|---|---|---|
| `alpha` | 0 a 360° | Hacia dónde apunta el teléfono, como una brújula (giro sobre Z) |
| `beta` | −180 a 180° | Inclinación hacia el frente o hacia atrás (giro sobre X) |
| `gamma` | −90 a 90° | Inclinación hacia los lados (giro sobre Y) |

### Cómo convierte la app los datos en información para el cuyo

```mermaid
flowchart LR
  A["devicemotion<br/>~63 lecturas/s"] --> B{"¿Trae aceleración<br/>lineal?"}
  B -- Sí --> C["Intensidad = |a|"]
  B -- No --> D["Intensidad = | |a con gravedad| − 9.81 |"]
  C --> E{"Nivel"}
  D --> E
  E -- "< 1.5 m/s²" --> F["En calma"]
  E -- "1.5 a 4" --> G["En movimiento"]
  E -- "≥ 4" --> H["Sacudida: se cuenta<br/>y el teléfono vibra"]
  A --> I["Filtro pasa-bajos<br/>(gravedad sin golpes)"] --> J["Inclinación y<br/>nivel de burbuja"]
```

1. **Intensidad del movimiento:** la magnitud de la aceleración sin gravedad, √(x² + y² + z²). Si el dispositivo no entrega la aceleración lineal, se calcula con la que incluye la gravedad restándole 9.81. En reposo da 0 aunque el teléfono esté inclinado.
2. **Nivel:** menos de **1.5 m/s²** es calma; de 1.5 a 4, movimiento (la vibración normal de un auto); **4 m/s² o más** es una sacudida, como un bache, un frenón o un golpe.
3. **Sacudidas:** un bache produce varias lecturas seguidas por encima de 4. Solo cuenta como una **nueva** sacudida si pasaron **800 ms** desde la anterior, así un bache no se cuenta 10 veces. En cada sacudida nueva, el teléfono **vibra 300 ms** (`Haptics.vibrate`); se puede desactivar.
4. **Inclinación:** es el ángulo entre el eje Z y la gravedad, `acos(|z| / |g|)`. Con 20° o más, la transportadora se considera inclinada. Para que el nivel no salte con cada bache, la gravedad pasa por un **filtro pasa-bajos** de 400 ms: sigue la inclinación sostenida e ignora los golpes cortos.
5. **Calificación del traslado:**

| Calificación | Cuándo | Recomendaciones |
|---|---|---|
| **Traslado tranquilo** | Menos de 1 sacudida por minuto y al menos 70 % del tiempo en calma | Ofrecerle agua y heno al llegar |
| **Algunas sacudidas** | Ni tranquilo ni muy movido | Sujetar la transportadora con el cinturón o en el piso del auto; toalla y heno en el fondo |
| **Traslado muy movido** | 4 o más sacudidas por minuto, una sacudida de 12 m/s² o más, o menos de 50 % del tiempo en calma | Dejarlo descansar, revisar que coma y beba (un cuyo que deja de comer necesita veterinario), manejar más despacio |

| Transportadora inclinada 30° | Explicación dentro de la app |
|:--:|:--:|
| ![](docs/sensores/capturas/07-transportadora-inclinada.png) | ![](docs/sensores/capturas/10-explicacion-datos.png) |

## 4. Código

| Archivo | Contenido |
|---|---|
| `ionic-app/src/app/services/motion.service.ts` | Suscripción a `accel` y `orientation`, validación de cada lectura, frecuencia de pantalla, vibración, detección de "sin sensor", permiso de iOS y contexto seguro |
| `ionic-app/src/app/shared/motion.ts` | Funciones puras: intensidad, nivel, inclinación, burbuja, filtro pasa-bajos, contador de sacudidas (`TripTracker`) y calificación |
| `ionic-app/src/app/shared/motion-chart.component.ts` | Gráfica SVG en vivo con las líneas de 1.5 y 4 m/s² |
| `ionic-app/src/app/shared/level-bubble.component.ts` | Nivel de burbuja |
| `ionic-app/src/app/pages/trip/` | Pestaña **Traslado** |
| `ionic-app/src/app/interfaces/motion.interface.ts` | Tipos `MotionSample`, `Vector3`, `Rotation`, `TripSummary` |
| `shared/motion.spec.ts` · `services/motion.service.spec.ts` | 18 pruebas nuevas |

**Cada lectura se valida antes de usarla:** en una PC el evento llega con los ejes en `null`, y en teléfonos sin giroscopio `rotationRate` viene vacío.

```ts
// shared/motion.ts
export function toVector(value): Vector3 | null {
  return value && isNumber(value.x) && isNumber(value.y) && isNumber(value.z) ? { x: value.x, y: value.y, z: value.z } : null;
}

export function motionIntensity(sample): number | null {
  if (sample.acceleration) return magnitude(sample.acceleration);
  if (sample.accelerationIncludingGravity) return Math.abs(magnitude(sample.accelerationIncludingGravity) - GRAVITY);
  return null;
}
```

**Contador de sacudidas:**

```ts
// shared/motion.ts · TripTracker.add()
if (level === 'sacudida' && timestamp - this.lastJoltAt >= JOLT_GAP_MS) {
  this.lastJoltAt = timestamp;
  this.jolts++;
  return true;          // el servicio vibra
}
if (level === 'sacudida') this.lastJoltAt = timestamp;   // el mismo bache sigue
```

**Filtro pasa-bajos de la gravedad (para el nivel):**

```ts
export function lowPass(previous: Vector3 | null, next: Vector3, intervalMs: number, timeConstantMs = 400): Vector3 {
  if (!previous) return next;
  const k = intervalMs / (timeConstantMs + intervalMs);
  return { x: previous.x + k * (next.x - previous.x), y: previous.y + k * (next.y - previous.y), z: previous.z + k * (next.z - previous.z) };
}
```

**Sin sensor, sin permiso o sin https:**

```ts
if (!('DeviceMotionEvent' in window)) throw new MotionError('unsupported', MESSAGES.unsupported);
if (!window.isSecureContext) throw new MotionError('insecure', MESSAGES.insecure);
if (typeof DeviceMotionEvent.requestPermission === 'function') {      // iOS 13+
  const answer = await DeviceMotionEvent.requestPermission().catch(() => 'denied');
  if (answer !== 'granted') throw new MotionError('denied', MESSAGES.denied);
}
// ... y si en 3 s no llega ninguna lectura válida: MotionError('no-data')
```

## 5. Video de funcionamiento en el dispositivo

APK `2.2.0` instalado en el **emulador de Android Studio (Pixel 7, Android 16)**. Los sensores virtuales se controlan desde la consola del emulador, como si el teléfono se moviera:

```bash
adb emu sensor set acceleration 0:0:9.81      # acostado y quieto (m/s², con gravedad)
adb emu sensor set acceleration 1.5:2.5:17.5  # un bache
adb emu sensor set gyroscope 0:0:0.9          # una curva (rad/s)
```

**Video:** `docs/sensores/video/demo-sensores.mp4` (1 min 22 s; los círculos blancos son los toques). Recorrido:

1. Login.
2. Pestaña **Traslado** con la explicación.
3. **Iniciar traslado** con el teléfono quieto: en calma, 0.0 m/s².
4. En camino: la vibración normal del auto se ve en la gráfica.
5. **Bache:** sacudida de 8.2 m/s²; se cuenta y el teléfono vibra.
6. Segundo bache.
7. **Curva:** el giroscopio marca 51.6 °/s y la aceleración lateral 2.7 m/s².
8. La transportadora se **inclina 30°**: la burbuja se pone naranja y avisa. Vuelve a nivelarse.
9. Tercer bache y **Terminar traslado**: 0:50, 3 sacudidas, máxima de 8.2 m/s², 93 % en calma, *Algunas sacudidas*, con recomendaciones.

El script que hace el recorrido, las capturas y el video está en `docs/sensores/generar-demo-sensores.mjs`. El registro de Android que demuestra las 3 vibraciones está en `docs/sensores/vibraciones-android.txt`.

## 6. Prompt utilizado para investigar la API y validación posterior

### Prompt de investigación

> Necesito implementar en mi app Ionic + Angular con Capacitor 8 (Cuyo Saludable, Android) al menos un sensor del dispositivo. Ya uso la cámara, el GPS y el estado de la red, así que quiero algo nuevo: el acelerómetro, el giroscopio o la orientación. Investiga:
> 1. Qué plugin oficial de Capacitor 8 sirve para leer el acelerómetro y la orientación, su versión compatible y su API (eventos, datos, unidades).
> 2. Si en Android necesita permisos o configuración en el `AndroidManifest.xml`, y qué pasa en iPhone y en el navegador.
> 3. Qué significa cada dato del evento (con y sin gravedad, giroscopio, orientación) y cada cuánto llega.
> 4. Qué casos de error debo manejar: dispositivo sin sensor, sin permiso, navegador de PC.
> 5. Cómo probarlo en el emulador de Android Studio sin mover un teléfono real.
>
> Propón una funcionalidad útil para dueños de cuyos que use esos datos. No me des nada por hecho: indica qué hay que comprobar después.

### Lo que respondió la IA

| Pregunta | Respuesta de la IA |
|---|---|
| Plugin | `@capacitor/motion` 8.0.1 (compatible con `@capacitor/core` 8). Eventos `accel` (= `devicemotion`) y `orientation` (= `deviceorientation`). Para avisar: `@capacitor/haptics` 8.0.2 (`Haptics.vibrate`) |
| Permisos | En Android, ninguno para el movimiento. En iOS 13+ hay que llamar a `DeviceMotionEvent.requestPermission()` desde un toque, y el plugin no lo hace solo. En el navegador, solo con https |
| Datos | Aceleración con y sin gravedad en m/s², giroscopio en °/s, orientación en grados, y `interval` en ms. Pueden venir en `null` |
| Errores | Sin el evento, fuera de https, permiso rechazado en iOS, y lecturas vacías en una PC |
| Prueba en emulador | Consola: `adb emu sensor set acceleration x:y:z` y `adb emu sensor set gyroscope x:y:z` (rad/s) |
| Funcionalidad | **Modo traslado:** sacudidas e inclinación de la transportadora durante el viaje al veterinario, con vibración y recomendaciones |

### Validación posterior: cada afirmación se comprobó

| # | Afirmación | Cómo se comprobó | Resultado |
|---|---|---|---|
| 1 | `@capacitor/motion` no tiene código nativo: en Android usa los eventos del WebView | Se leyó `node_modules/@capacitor/motion/dist/esm/index.js`: `android: () => import('./web')`, y el paquete no tiene carpeta `android/` | **Correcto** |
| 2 | En Android no pide permiso | Manifiesto final del APK: solo `VIBRATE` (del plugin de vibración, sin diálogo). En el video no aparece ningún diálogo | **Correcto** |
| 3 | En reposo y boca arriba, el acelerómetro con gravedad marca (0, 0, 9.81) | Emulador en `0:0:9.81` → la app muestra `0.00, 0.00, 9.80` | **Correcto** |
| 4 | El giroscopio llega en grados por segundo | Emulador con 0.9 rad/s → la app muestra **51.6 °/s** (0.9 × 57.296 = 51.57) | **Correcto**: Android convierte los rad/s |
| 5 | La documentación del plugin dice que `orientation` entrega "grados por segundo" | Con la transportadora quieta a 30°, el evento entrega β = 15 y γ = −25 constantes, aunque no hay giro | **La documentación del plugin está mal**: son ángulos, no velocidades. Se aclaró en el código y en la app |
| 6 | Las lecturas llegan a unos 60 por segundo | `interval` = 16 ms → **63 lecturas por segundo** | **Correcto** |
| 7 | Los valores llegan con toda la precisión del sensor | Todos los valores que llegan al WebView son múltiplos de 0.1 | **Incompleto**: Chrome redondea los sensores a 0.1 por privacidad. No afecta a los límites de 1.5 y 4 m/s² |
| 8 | Sin sensor de aceleración lineal, `acceleration` vendría vacío | El emulador no tiene ese sensor y aun así llega: Chrome lo calcula con un filtro sobre el acelerómetro | **Incorrecto**. Consecuencia: un cambio de inclinación instantáneo se registra como un golpe (ver los problemas) |
| 9 | Inclinación de 30°: `acos(8.5 / 9.79)` = 29.8° | Emulador en `4.1:2.6:8.5` → la app muestra **30°** e *Inclinada* | **Correcto** |
| 10 | `Haptics.vibrate({ duration: 300 })` hace vibrar el teléfono | `adb shell dumpsys vibrator_manager`: **3 vibraciones de ~300 ms** de `com.cuyosaludable.app`, a la hora de los 3 baches | **Correcto** |
| 11 | En iOS se necesita `requestPermission()`, y fuera de https no hay eventos | Pruebas unitarias del servicio (permiso rechazado, `isSecureContext = false`, sin `DeviceMotionEvent`) | **Probado en código**; no se probó en un iPhone real |

### Problemas encontrados al validar y cómo se corrigieron

| Problema | Cómo se detectó | Corrección |
|---|---|---|
| El nivel de burbuja **saltaba a naranja con cada bache** | Captura de la primera grabación: una sacudida marcaba "Inclinada" | La inclinación usaba la lectura cruda, que incluye el golpe. Ahora se calcula con la gravedad **filtrada** (pasa-bajos de 400 ms). Se agregó una prueba: un golpe de 64 ms deja la inclinación por debajo de 10°, y una inclinación sostenida de 30° se alcanza en 2 s |
| Se contaron **5 sacudidas para 3 baches** | Resumen de la primera grabación | El simulador inclinaba la transportadora de 0° a 30° en una sola lectura, y Chrome lo calcula como un golpe (punto 8). En la realidad una inclinación tarda más de un segundo, así que el simulador ahora inclina en 1.5 s: **3 baches = 3 sacudidas**. Que una caída brusca de la transportadora cuente como sacudida es correcto |
| El APK no mostraba la pestaña nueva | Primera prueba en el emulador | `ng build` compila para XAMPP (`../app`); el APK se arma con `npm run build:mobile` |
| Una prueba de la gráfica esperaba `316.0` | Falla de Vitest | El cálculo correcto es 78 × 320 / 79 = 315.95 → `315.9`; el error estaba en la prueba |

## Verificación

| Prueba | Resultado |
|---|---|
| Pruebas unitarias (Vitest) | 13 archivos, **89 pruebas aprobadas**. Nuevas: validación de lecturas, intensidad con y sin aceleración lineal, niveles y sus límites, inclinación, burbuja, filtro pasa-bajos, contador de sacudidas, calificación, gráfica, y el servicio (suscripción, lectura, vibración, fin, sin sensor, permiso de iOS, sin https) |
| `ng lint` · `ng build` · `gradlew assembleDebug` | Sin errores ni advertencias |
| Recorrido en el emulador | 10 capturas y video, con los valores comprobados contra lo que se envió a los sensores virtuales |
