# Cómo ayudó la IA a diseñar las reglas de contexto

**Proyecto:** Cuyo Saludable v2.3.0 · **Asistente:** Claude (Claude Code) · **Fecha:** 20/11/2026

> **Resumen:** la IA propuso qué variables usar y cómo combinarlas en reglas SI / ENTONCES, encontró los casos en que una regla daría una decisión equivocada y escribió las pruebas que lo demuestran. Las decisiones de diseño (qué umbrales usar y qué regla gana en un conflicto) quedaron escritas y explicadas, para que el estudiante pueda revisarlas y cambiarlas.

## 1. Punto de partida

La petición fue el texto de la actividad: *"Crear reglas para que el comportamiento de la aplicación cambie dependiendo del contexto. Ejemplo: si el usuario se encuentra dentro de determinada zona y existe conexión a Internet, habilitar cierta funcionalidad"*, con el mismo formato de entregables de las actividades anteriores.

La IA partió de lo que la app ya sabía medir en entregas anteriores:
- la conexión (v1.3);
- la ubicación GPS y el clima (v2.1);
- los sensores de movimiento del modo traslado (v2.2).

También agregó una variable nueva: la **batería**, con `@capacitor/device`.

## 2. Qué propuso la IA

| Paso | Propuesta | Por qué |
|---|---|---|
| Elegir la **zona** | Una "casa de mis cuyos" que el usuario guarda, con un radio (200 m, 500 m o 1 km) | El ejemplo de la actividad pide una zona. Para esta app, la zona que importa es donde viven los cuyos: el clima de esa zona es el que les afecta |
| Elegir las **variables** | Conexión, zona, clima de la casa, batería y traslado en curso | Se descartaron la hora del día (no cambiaba ninguna decisión importante) y la ciudad por nombre (requiere internet para saberla; el GPS no) |
| Escribir las **reglas** | 4 reglas SI (condiciones unidas con Y) ENTONCES (acción) | Las reglas con solo Y se pueden explicar en pantalla condición por condición: el usuario ve cuál falló |
| Separar **datos y decisiones** | Funciones puras: `buildContext` (datos crudos → variables) y `evaluateRules` (variables → reglas y decisiones) | Se pueden probar con una tabla de escenarios sin teléfono, sin GPS y sin internet |
| Mostrarlo | Pantalla **Contexto y reglas** con las variables en vivo y cada regla con sus condiciones, más avisos en Mis cuyos | La actividad pide que el comportamiento *cambie*: los avisos son el cambio visible, y la pantalla de reglas explica por qué |

## 3. Casos problemáticos que encontró la IA (y cómo se resolvieron)

| Caso | Qué habría pasado | Solución en las reglas |
|---|---|---|
| El último clima guardado era de otra ciudad | Estando en casa, la app mostraría una alerta de calor con el clima de un viaje anterior | El clima solo cuenta como "clima de la casa" si se consultó a 15 km o menos de la casa. Open-Meteo responde con el punto de su cuadrícula, así que una tolerancia de 0 km nunca coincidiría |
| La ubicación guardada era de hace horas | La app diría "estás en casa" aunque el usuario ya se hubiera ido | Una ubicación de más de 30 min no cuenta: la zona pasa a "sin ubicación reciente" y no se activa ninguna regla de zona |
| La alerta usaba un clima viejo | Se avisaría de un calor que ya pasó | R2 exige un clima consultado hace 60 min o menos |
| R1 (actualizar el clima solo) y R4 (ahorrar batería) chocan | La app gastaría batería y datos justo cuando hay poca | **Prioridad:** R4 pausa la actualización automática, pero el clima ya guardado se sigue mostrando. La regla R1 lo explica en pantalla |
| Fuera de casa, la sugerencia de traslado aparecería todo el tiempo | Sería molesta durante el propio traslado | R3 tiene una segunda condición: no hay un traslado en curso |
| Revisar el contexto podía hacer aparecer el diálogo de permiso | La app pediría la ubicación sin que el usuario tocara nada | El contexto solo lee la ubicación si el permiso **ya** está concedido |
| Navegadores sin Battery API | `getBatteryInfo` lanza un error | La batería queda "No disponible" y R4 simplemente no aplica |

## 4. Cómo se validó

1. **13 escenarios en una tabla de pruebas** (`context-rules.spec.ts`): para cada combinación de variables, qué reglas deben quedar activas. Incluye los límites exactos, como una batería de 20 % o el borde del radio de la casa.
2. **Pruebas del servicio** (`context.service.spec.ts`): por ejemplo, que la batería se lee como porcentaje, que nunca aparece el diálogo de permiso, que R1 trae sola el clima y que R4 pone el traslado en ahorro.
3. **5 escenarios reales en el emulador**: la zona, la conexión y la batería se cambiaron desde fuera de la app (GPS, modo avión y batería del emulador), con capturas y un video por escenario.

## 5. Qué decidió el estudiante y qué puede ajustar

Los umbrales están juntos en `LIMITS` (`shared/context-rules.ts`), cada uno con su explicación:
- 30 min de vigencia para la ubicación;
- 60 min de vigencia para el clima;
- 15 km de tolerancia para el clima de la casa;
- 20 % de batería;
- 30 min entre actualizaciones automáticas.

Son valores razonables, pero no los únicos posibles. Si se cambia alguno, la tabla de escenarios dirá qué comportamiento cambia.

> **Uso responsable:** la IA propuso y programó. Cada propuesta se comprobó con pruebas y en el emulador antes de entregarse. Una regla mal diseñada no falla con un error: toma una decisión equivocada en silencio. Por eso cada regla muestra en pantalla qué condición se cumplió y con qué valor.
