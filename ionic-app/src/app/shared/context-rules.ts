import {
  AppContext,
  BatteryState,
  ClimateLevel,
  GeoPoint,
  HomeZone,
  RuleCondition,
  RuleResult,
  RulesEvaluation,
  WeatherReport,
  ZoneStatus,
} from '../interfaces';
import { assessClimate } from './climate';

/** Radio de la Tierra (m) para la fórmula de haversine. */
const EARTH_RADIUS_M = 6_371_000;

/** Límites de las reglas (en un solo lugar para documentarlos y probarlos). */
export const LIMITS = {
  /** Una ubicación con más minutos que esto ya no dice dónde está el usuario. */
  positionMaxAgeMin: 30,
  /** El clima de la casa se considera al día durante este tiempo. */
  weatherMaxAgeMin: 60,
  /** Open-Meteo responde con el punto de su cuadrícula, a unos km del pedido: hasta aquí es "el clima de la casa". */
  weatherMatchKm: 15,
  /** Batería baja (%). */
  lowBattery: 20,
  /** Cada cuánto se actualiza solo el clima con la regla R1 (min). */
  autoRefreshMin: 30,
};

/** Niveles de clima que son un riesgo para la salud de un cuyo. */
export const RISKY_CLIMATE: ClimateLevel[] = ['frio', 'calor', 'peligro'];

/** Distancia en metros entre dos puntos (fórmula de haversine). */
export function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

const minutesSince = (iso: string | number, now: number) => Math.max(0, (now - new Date(iso).getTime()) / 60000);

export interface ContextInputs {
  online: boolean;
  position: GeoPoint | null;
  home: HomeZone | null;
  weather: WeatherReport | null;
  battery: BatteryState | null;
  tripActive: boolean;
  now: number;
}

/** Convierte los datos crudos (GPS, clima, batería...) en las variables de contexto que leen las reglas. */
export function buildContext(input: ContextInputs): AppContext {
  const { position, home, weather, now } = input;
  const positionAgeMin = position ? minutesSince(position.timestamp, now) : null;

  let zone: ZoneStatus;
  let distanceToHome: number | null = null;
  if (!home) zone = 'sin-casa';
  else if (!position || positionAgeMin! > LIMITS.positionMaxAgeMin) zone = 'sin-ubicacion';
  else {
    distanceToHome = distanceMeters(position, home);
    zone = distanceToHome <= home.radius ? 'casa' : 'fuera';
  }

  // El último clima solo cuenta como "clima de la casa" si se consultó en la zona de la casa
  const isHomeWeather = !!home && !!weather?.fetchedAt && distanceMeters(weather, home) <= LIMITS.weatherMatchKm * 1000;
  return {
    online: input.online,
    zone,
    distanceToHome,
    positionAgeMin,
    homeClimate: isHomeWeather ? assessClimate(weather) : null,
    homeTemperature: isHomeWeather ? weather.temperature : null,
    homeWeatherAgeMin: isHomeWeather ? minutesSince(weather.fetchedAt!, now) : null,
    battery: input.battery,
    tripActive: input.tripActive,
  };
}

// ---------- Textos de cada variable (los mismos en las reglas y en la pantalla) ----------
export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function zoneLabel(ctx: AppContext): string {
  switch (ctx.zone) {
    case 'casa':
      return `En casa (a ${formatDistance(ctx.distanceToHome!)})`;
    case 'fuera':
      return `Fuera de casa (a ${formatDistance(ctx.distanceToHome!)})`;
    case 'sin-casa':
      return 'Casa no definida';
    default:
      return 'Sin ubicación reciente';
  }
}

export function batteryLabel(battery: BatteryState | null): string {
  if (!battery) return 'No disponible';
  return `${battery.level} %${battery.charging ? ' (cargando)' : ''}`;
}

const yes = (label: string, met: boolean, value: string): RuleCondition => ({ label, met, value });

/**
 * Evalúa las 4 reglas de decisión. Cada regla es un SI (condiciones unidas con Y) ENTONCES (acción).
 * Prioridad: R4 (batería) está por encima de R1 en la actualización automática del clima.
 */
export function evaluateRules(ctx: AppContext): RulesEvaluation {
  const atHome = yes('Estás dentro de la zona de la casa', ctx.zone === 'casa', zoneLabel(ctx));
  const online = yes('Hay conexión a Internet', ctx.online, ctx.online ? 'En línea' : 'Sin conexión');
  const freshWeather = yes(
    `Clima de la casa consultado hace ${LIMITS.weatherMaxAgeMin} min o menos`,
    ctx.homeWeatherAgeMin !== null && ctx.homeWeatherAgeMin <= LIMITS.weatherMaxAgeMin,
    ctx.homeWeatherAgeMin === null ? 'Sin datos' : `Hace ${Math.round(ctx.homeWeatherAgeMin)} min`,
  );
  const risky = yes(
    'El clima es de riesgo para el cuyo (frío, calor o peligro)',
    !!ctx.homeClimate && RISKY_CLIMATE.includes(ctx.homeClimate.level),
    ctx.homeClimate ? `${ctx.homeTemperature} °C · ${ctx.homeClimate.title}` : 'Sin datos',
  );
  const away = yes('Estás fuera de la zona de la casa', ctx.zone === 'fuera', zoneLabel(ctx));
  const noTrip = yes('No hay un traslado en curso', !ctx.tripActive, ctx.tripActive ? 'Traslado activo' : 'Sin traslado');
  const lowBattery = yes(
    `Batería al ${LIMITS.lowBattery} % o menos`,
    !!ctx.battery && ctx.battery.level <= LIMITS.lowBattery,
    batteryLabel(ctx.battery),
  );
  const notCharging = yes('El teléfono no se está cargando', !!ctx.battery && !ctx.battery.charging, batteryLabel(ctx.battery));

  const rule = (id: RuleResult['id'], name: string, action: string, conditions: RuleCondition[]): RuleResult => ({
    id,
    name,
    action,
    conditions,
    active: conditions.every((c) => c.met),
  });

  const r1 = rule('R1', 'Clima de la casa en vivo', `Muestra el clima de la casa en Mis cuyos y lo actualiza solo cada ${LIMITS.autoRefreshMin} min`, [
    atHome,
    online,
  ]);
  const r2 = rule('R2', 'Alerta de calor o frío en casa', 'Muestra una alerta con recomendaciones en Mis cuyos', [atHome, online, freshWeather, risky]);
  const r3 = rule('R3', 'Sugerir el modo traslado', 'Fuera de casa, sugiere activar el modo traslado (¿llevas a tu cuyo?)', [away, noTrip]);
  const r4 = rule(
    'R4',
    'Ahorro de batería',
    'Oculta el mapa, quita la gráfica en vivo y la vibración del traslado, y deja de actualizar el clima solo',
    [lowBattery, notCharging],
  );
  if (r1.active && r4.active) r1.note = 'La actualización automática está en pausa por la regla R4 (prioridad: batería).';

  return {
    rules: [r1, r2, r3, r4],
    decisions: {
      homeWeather: r1.active,
      autoRefreshWeather: r1.active && !r4.active,
      climateAlert: r2.active,
      suggestTrip: r3.active,
      batterySaver: r4.active,
    },
  };
}
