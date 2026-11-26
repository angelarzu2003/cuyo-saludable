# Reglas de contexto — Cuyo Saludable v2.3.0

La app **cambia su comportamiento según el contexto** del usuario: dónde está respecto a la casa de sus cuyos, si tiene internet, cómo está el clima en casa, cuánta batería le queda y si está llevando a su cuyo en un traslado. Con estas **5 variables**, **4 reglas de decisión** encienden o apagan funciones: el clima de la casa, una alerta de calor o frío, la sugerencia del modo traslado y un modo de ahorro de batería.

Siguiendo el ejemplo de la actividad, la regla **R1** dice: *si el usuario está dentro de la zona de la casa **y** hay conexión a Internet, se habilita el clima de la casa en vivo*.

| Requisito | Dónde se cumple | Evidencia |
|---|---|---|
| **Por lo menos dos variables de contexto** | 5 variables: conexión, zona por GPS, clima de la casa, batería y traslado en curso | §1 · pantalla *Contexto y reglas* |
| **Tres reglas de decisión** | 4 reglas SI / ENTONCES, con una prioridad cuando dos chocan | §2 |
| **Código funcional** | `shared/context-rules.ts` (motor de reglas), `services/context.service.ts` (variables en vivo), avisos y pantalla de reglas; 24 pruebas nuevas, 113 en total | §4 |
| **Diagrama de reglas** | Diagrama de flujo de variables → reglas → acciones | §3 · `docs/reglas/diagrama-reglas.png` |
| **Evidencia de al menos tres escenarios de prueba** | 5 escenarios en el emulador (con capturas y un video cada uno) y 13 escenarios en pruebas automáticas | §5 |
| **Documento corto: cómo la IA ayudó a diseñar las reglas** | `docs/reglas/COMO_AYUDO_LA_IA.md` | §6 |

---

## 1. Variables de contexto

| # | Variable | De dónde sale | Valores | Cómo se mantiene al día |
|---|---|---|---|---|
| 1 | **Conexión** | `ConnectivityService` (evento del sistema y si la API responde) | En línea / Sin conexión | Sola: es un *signal* que cambia al perder o recuperar la red |
| 2 | **Zona** | GPS (`@capacitor/geolocation`) comparado con la casa guardada, con la fórmula de haversine | En casa / Fuera de casa (con la distancia) / Casa no definida / Sin ubicación reciente | Al abrir Mis cuyos o Contexto, cada 5 min y con el botón de actualizar. Solo si el permiso ya está concedido |
| 3 | **Clima de la casa** | Open-Meteo, en la ubicación de la casa | Temperatura y nivel para el cuyo (frío, fresco, ideal, calor, peligro) y su antigüedad | Lo trae la regla R1 cada 30 min |
| 4 | **Batería** | `@capacitor/device` (`getBatteryInfo`) | Porcentaje y si se está cargando / No disponible | Cada 30 s y al actualizar el contexto |
| 5 | **Traslado** | `MotionService` (modo traslado de la v2.2) | En curso / Sin traslado | Sola: es un *signal* |

**La casa de los cuyos** se define en *Perfil → Contexto y reglas → Usar mi ubicación actual como casa*, con un radio de 200 m, 500 m o 1 km. Se guarda solo en el teléfono.

**Para que las variables no engañen a las reglas:**
- Una ubicación de más de **30 min** ya no cuenta: la zona pasa a "sin ubicación reciente".
- El último clima consultado solo cuenta como "clima de la casa" si se pidió a **15 km o menos** de la casa. Open-Meteo responde con el punto de su cuadrícula, que queda a unos km del punto pedido.
- El contexto **nunca** muestra el diálogo de permiso: solo lee el GPS si el permiso ya está concedido.

## 2. Reglas de decisión

Cada regla es **SI** (todas sus condiciones, unidas con **Y**) **ENTONCES** (acción). Se recalculan solas cada vez que cambia una variable, porque el contexto es un `computed` de Angular.

| Regla | SI... | ENTONCES... |
|---|---|---|
| **R1 · Clima de la casa en vivo** | Estás dentro de la zona de la casa **Y** hay conexión a Internet | Mis cuyos muestra el clima de la casa y la app lo actualiza sola cada 30 min |
| **R2 · Alerta de calor o frío** | Se cumple R1 **Y** el clima de la casa es de hace 60 min o menos **Y** es de riesgo para el cuyo (frío por debajo de 12 °C, calor desde 25 °C o peligro desde 28 °C) | Mis cuyos muestra una alerta con recomendaciones (sombra y agua, o abrigo y heno) |
| **R3 · Sugerir el modo traslado** | Estás fuera de la zona de la casa **Y** no hay un traslado en curso | Mis cuyos pregunta "¿Llevas a tu cuyo?" con un botón al modo traslado |
| **R4 · Ahorro de batería** | La batería está al 20 % o menos **Y** el teléfono no se está cargando | Entorno oculta el mapa (descarga imágenes); el traslado deja la gráfica en vivo y la vibración y actualiza la pantalla 2 veces por segundo en lugar de 10; el clima ya no se actualiza solo |

**Prioridad:** cuando R1 y R4 están activas a la vez, **gana R4** en la actualización automática del clima: se ahorra batería y datos. El clima ya guardado se sigue mostrando, y la tarjeta de R1 lo explica: *"La actualización automática está en pausa por la regla R4"*.

**Qué pasa cuando una regla no se cumple:**
- **R1 o R2:** en casa pero sin internet, Mis cuyos avisa *"Sin internet: alertas de clima en pausa"* y muestra la hora del último clima.
- **R3:** durante un traslado no se sugiere otro.
- **R4:** con el cargador conectado, todo vuelve a la normalidad.

## 3. Diagrama de reglas

```mermaid
flowchart LR
  C(["Conexión<br/>en línea / sin conexión"])
  Z(["Zona por GPS<br/>casa / fuera / sin datos"])
  W(["Clima de la casa<br/>nivel y antigüedad"])
  T(["Traslado<br/>en curso / no"])
  B(["Batería<br/>% y si carga"])

  Z --> R1{"R1<br/>¿En casa Y<br/>con internet?"}
  C --> R1
  R1 -- Sí --> A1["Clima de la casa en Mis cuyos<br/>+ actualización automática (30 min)"]

  R1 -- Sí --> R2{"R2<br/>¿Clima de ≤ 60 min<br/>Y de riesgo?"}
  W --> R2
  R2 -- Sí --> A2["Alerta de calor o frío<br/>con recomendaciones"]

  Z --> R3{"R3<br/>¿Fuera de casa Y<br/>sin traslado?"}
  T --> R3
  R3 -- Sí --> A3["Sugerir el<br/>modo traslado"]

  B --> R4{"R4<br/>¿Batería ≤ 20 %<br/>Y sin cargar?"}
  R4 -- Sí --> A4["Ahorro de batería: sin mapa,<br/>traslado sin gráfica ni vibración"]
  A4 -. "Prioridad: pausa la<br/>actualización automática" .-> A1

  classDef variable fill:#eef2ff,stroke:#6366f1,color:#1f2328
  classDef rule fill:#e8f5ee,stroke:#2e9e6b,stroke-width:2px,color:#1f2328
  classDef action fill:#fff7e0,stroke:#d97706,color:#1f2328
  class C,Z,W,T,B variable
  class R1,R2,R3,R4 rule
  class A1,A2,A3,A4 action
```

**Cómo fluye la información dentro de la app:**

```mermaid
flowchart LR
  S1["GPS · Open-Meteo<br/>Batería · Red · Sensores"] --> BC["buildContext()<br/>datos crudos → 5 variables"]
  BC --> ER["evaluateRules()<br/>4 reglas → decisiones"]
  ER --> UI1["Mis cuyos<br/>avisos R1 a R4"]
  ER --> UI2["Entorno<br/>mapa (R4)"]
  ER --> UI3["Traslado<br/>gráfica y vibración (R4)"]
  ER --> UI4["Contexto y reglas<br/>condición por condición"]
  ER --> EF["Efecto R1<br/>trae el clima solo"]
  EF -. "nuevo clima" .-> BC
```

## 4. Código funcional

| Archivo | Contenido |
|---|---|
| `ionic-app/src/app/shared/context-rules.ts` | **Motor de reglas** (funciones puras): `buildContext`, `evaluateRules`, `distanceMeters` (haversine) y los umbrales `LIMITS` |
| `ionic-app/src/app/services/context.service.ts` | Junta las variables en vivo, recalcula las reglas y aplica los efectos (R1 trae el clima; R4 pone el traslado en ahorro); guarda la casa |
| `ionic-app/src/app/shared/context-banner.component.ts` | Avisos de Mis cuyos según las reglas activas |
| `ionic-app/src/app/pages/context/` | Pantalla **Contexto y reglas**: variables, decisiones, casa y cada regla con sus condiciones |
| `ionic-app/src/app/interfaces/context.interface.ts` | Tipos `AppContext`, `RuleResult`, `ContextDecisions`, `HomeZone` |
| Cambios en `location`, `trip`, `cuyos`, `profile`, `motion.service.ts` y `weather.service.ts` | Las páginas obedecen las decisiones |
| `shared/context-rules.spec.ts` · `services/context.service.spec.ts` | 24 pruebas nuevas |

**Una regla en el código:** las condiciones guardan también el valor que se comparó, para mostrarlo en pantalla.

```ts
// shared/context-rules.ts
const atHome = yes('Estás dentro de la zona de la casa', ctx.zone === 'casa', zoneLabel(ctx));
const online = yes('Hay conexión a Internet', ctx.online, ctx.online ? 'En línea' : 'Sin conexión');

const r1 = rule('R1', 'Clima de la casa en vivo', 'Muestra el clima de la casa en Mis cuyos y lo actualiza solo cada 30 min', [atHome, online]);
const r2 = rule('R2', 'Alerta de calor o frío en casa', 'Muestra una alerta con recomendaciones en Mis cuyos', [atHome, online, freshWeather, risky]);
const r3 = rule('R3', 'Sugerir el modo traslado', '...', [away, noTrip]);
const r4 = rule('R4', 'Ahorro de batería', '...', [lowBattery, notCharging]);
// rule() marca la regla como activa si TODAS sus condiciones se cumplen: conditions.every((c) => c.met)

return {
  rules: [r1, r2, r3, r4],
  decisions: {
    homeWeather: r1.active,
    autoRefreshWeather: r1.active && !r4.active,   // prioridad: R4 gana
    climateAlert: r2.active,
    suggestTrip: r3.active,
    batterySaver: r4.active,
  },
};
```

**Las reglas se recalculan solas** cuando cambia cualquier variable:

```ts
// services/context.service.ts
readonly context = computed(() => buildContext({
  online: this.connectivity.isOnline(),
  position: this.location.lastPosition(),
  home: this.home(),
  weather: this.weather.last(),
  battery: this.battery(),
  tripActive: this.motion.isRunning(),
  now: this.now(),
}));
readonly evaluation = computed(() => evaluateRules(this.context()));
readonly decisions = computed(() => this.evaluation().decisions);

constructor() {
  effect(() => this.motion.saverMode.set(this.decisions().batterySaver));   // R4 → traslado en ahorro
  effect(() => {                                                           // R1 → trae el clima de la casa
    const { autoRefreshWeather } = this.decisions();
    const age = this.context().homeWeatherAgeMin;
    if (autoRefreshWeather && (age === null || age >= LIMITS.autoRefreshMin)) void this.refreshHomeWeather();
  });
}
```

**Las páginas solo leen las decisiones:**

```html
<!-- location.page.html: regla R4 -->
@if (contextService.decisions().batterySaver) {
  <p class="hint warn">Mapa oculto para ahorrar batería (regla R4).</p>
} @else {
  <app-location-map ... />
}
```

## 5. Evidencia: escenarios de prueba

### En el emulador (Android 16, Pixel 7)

Las variables se cambiaron **desde fuera de la app**, como cambiarían en la vida real:
- **Zona:** `adb emu geo fix` (GPS).
- **Conexión:** `cmd connectivity airplane-mode` (modo avión).
- **Batería:** `adb emu power capacity` y `adb emu power ac`.
- **Traslado:** desde la propia app.
- **Clima:** es el real de cada ciudad en el momento de la prueba.

| # | Contexto (variables) | Reglas activas | Qué cambió en la app | Video |
|---|---|---|---|---|
| **1** | En casa (Guadalajara), con internet, 22.1 °C (*temperatura ideal*), batería 100 % | **R1** | Mis cuyos muestra "En casa · 22.1 °C · Temperatura ideal" | `escenario-1-en-casa-clima-ideal.mp4` |
| **2** | La casa se mueve a Mérida: con internet, **29.4 °C** (*peligro de golpe de calor*) | **R1, R2** | Alerta roja en Mis cuyos con recomendaciones (sombra, agua, verduras con agua) | `escenario-2-en-casa-con-calor.mp4` |
| **3** | En casa, **modo avión** (sin internet) | ninguna → al volver la red, **R1, R2** | "Sin internet: alertas de clima en pausa" con el último clima; al reconectarse, las reglas vuelven solas | `escenario-3-sin-internet.mp4` |
| **4** | **A 4.4 km** de casa, con internet → luego con un **traslado en curso** | **R3** → ninguna | "¿Llevas a tu cuyo?" con un botón al modo traslado; al iniciar el traslado la sugerencia desaparece | `escenario-4-fuera-de-casa.mp4` |
| **5** | En casa con calor y **batería al 15 % sin cargar** → luego **cargando** | **R1, R2, R4** → R1, R2 | Aviso de ahorro, mapa oculto en Entorno, traslado sin gráfica ni vibración y clima sin actualizar solo (prioridad de R4). Con el cargador, todo vuelve a la normalidad | `escenario-5-bateria-baja.mp4` |

| Escenario 1: en casa, clima ideal (R1) | Escenario 2: en casa, calor (R1 y R2) |
|:--:|:--:|
| ![](docs/reglas/capturas/02-e1-contexto.png) | ![](docs/reglas/capturas/05-e2-contexto.png) |
| ![](docs/reglas/capturas/04-e1-mis-cuyos.png) | ![](docs/reglas/capturas/07-e2-alerta-calor.png) |

| Escenario 3: sin internet (ninguna) | Escenario 4: fuera de casa (R3) |
|:--:|:--:|
| ![](docs/reglas/capturas/08-e3-mis-cuyos.png) | ![](docs/reglas/capturas/12-e4-sugerir-traslado.png) |
| ![](docs/reglas/capturas/09-e3-contexto.png) | ![](docs/reglas/capturas/13-e4-traslado-en-curso.png) |

| Escenario 5: batería baja (R4 y su prioridad sobre R1) | Escenario 5: efectos de R4 |
|:--:|:--:|
| ![](docs/reglas/capturas/14-e5-contexto.png) | ![](docs/reglas/capturas/17-e5-entorno-sin-mapa.png) |
| ![](docs/reglas/capturas/15-e5-prioridad.png) | ![](docs/reglas/capturas/18-e5-traslado-ahorro.png) |

**Observaciones de la prueba:**
- **Zona tras moverse:** `getCurrentPosition` acepta una ubicación de hasta 30 s (`maximumAge`), así que justo después de moverse la zona puede tardar hasta 30 s en cambiar. Para esta app es aceptable.
- **Nivel de burbuja en el escenario 5:** marca 85° porque el emulador está "de pie" por defecto. No es parte de esta prueba.
- **Las 19 capturas** están en `docs/reglas/capturas/` y los 5 videos en `docs/reglas/video/`.

### En pruebas automáticas (13 escenarios)

`context-rules.spec.ts` comprueba, para cada combinación de variables, qué reglas quedan activas:

| # | Escenario | Reglas activas |
|---|---|---|
| 1 | En casa, con internet, clima ideal | R1 |
| 2 | En casa, con internet, calor de 30 °C | R1, R2 |
| 3 | En casa, con internet, frío de 8 °C | R1, R2 |
| 4 | En casa **sin** internet y calor | ninguna |
| 5 | En casa con calor, pero el clima es de hace 2 h | R1 |
| 6 | Fuera de casa | R3 |
| 7 | Fuera de casa con traslado en curso | ninguna |
| 8 | En casa con batería al 15 % | R1, R4 |
| 9 | Batería al 15 % pero cargando | R1 |
| 10 | Batería justo en el límite (20 %) | R1, R4 |
| 11 | Navegador sin Battery API | R1 |
| 12 | Sin casa definida | ninguna |
| 13 | Fuera, sin internet y batería baja | R3, R4 |

Además:
- **Variables:** se prueban la distancia (1° de latitud = 111.2 km), los cuatro estados de la zona y el borde del radio, el clima de otra ciudad, el clima sin fecha y la ubicación vieja.
- **Prioridad:** se prueba que R4 pausa la actualización de R1 sin ocultar el clima.
- **Servicio:** que la batería se lee como porcentaje, que nunca muestra el diálogo de permiso, que R1 trae sola el clima, que sin conexión se apagan R1 y R2, y que R4 pone el traslado en ahorro.

## 6. Cómo ayudó la IA a diseñar las reglas

El documento corto está en `docs/reglas/COMO_AYUDO_LA_IA.md` y también va en PDF en el entregable. En resumen:
- **Variables:** la IA propuso las 5 a partir de lo que la app ya medía, y descartó la hora del día y la ciudad por nombre.
- **Forma de las reglas:** escribió las reglas como SI / Y / ENTONCES para poder explicarlas condición por condición, y separó el motor de reglas en funciones puras para probarlo con una tabla de escenarios.
- **Casos problemáticos:** encontró 7 casos en que una regla habría tomado una decisión equivocada:
  - un clima de otra ciudad;
  - una ubicación vieja;
  - un clima viejo;
  - el choque entre R1 y R4;
  - la sugerencia de traslado durante un traslado;
  - el diálogo de permiso que aparecería sin que el usuario tocara nada;
  - los navegadores sin batería.
- **Validación:** cada caso tiene su prueba, y los umbrales están juntos en `LIMITS` para que el estudiante los ajuste.

## Verificación

| Prueba | Resultado |
|---|---|
| Pruebas unitarias (Vitest) | 15 archivos, **113 pruebas aprobadas** (24 nuevas) |
| `ng lint` · `ng build` · `gradlew assembleDebug` | Sin errores ni advertencias |
| Escenarios en el emulador | 5 escenarios con capturas y un video por escenario |
