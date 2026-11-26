import { BatteryState, GeoPoint, HomeZone, WeatherReport } from '../interfaces';
import { buildContext, ContextInputs, distanceMeters, evaluateRules, formatDistance, LIMITS, zoneLabel } from './context-rules';

const NOW = Date.parse('2026-11-20T12:00:00Z');
const minutesAgo = (min: number) => NOW - min * 60000;

/** Casa en Durango, radio de 500 m. */
const HOME: HomeZone = { latitude: 24.0277, longitude: -104.6532, radius: 500, savedAt: '2026-11-20T10:00:00Z' };
const point = (latitude: number, longitude: number, ageMin = 1): GeoPoint => ({
  latitude,
  longitude,
  accuracy: 10,
  altitude: null,
  timestamp: minutesAgo(ageMin),
});
const AT_HOME = point(24.029, -104.6532); // ~145 m al norte
const AWAY = point(24.0677, -104.6532); // ~4.4 km al norte
const weather = (temperature: number, ageMin = 5, at = HOME): WeatherReport => ({
  temperature,
  apparentTemperature: temperature,
  humidity: 40,
  todayMax: temperature + 2,
  todayMin: temperature - 6,
  weatherCode: 0,
  time: '2026-11-20T06:00',
  latitude: at.latitude + 0.01, // Open-Meteo responde con el punto de su cuadrícula, cerca del pedido
  longitude: at.longitude,
  fetchedAt: new Date(minutesAgo(ageMin)).toISOString(),
});
const FULL: BatteryState = { level: 80, charging: false };
const LOW: BatteryState = { level: 15, charging: false };

const inputs = (overrides: Partial<ContextInputs>): ContextInputs => ({
  online: true,
  position: AT_HOME,
  home: HOME,
  weather: weather(22),
  battery: FULL,
  tripActive: false,
  now: NOW,
  ...overrides,
});
const activeRules = (overrides: Partial<ContextInputs>) =>
  evaluateRules(buildContext(inputs(overrides)))
    .rules.filter((rule) => rule.active)
    .map((rule) => rule.id);

describe('Reglas de contexto', () => {
  it('distancia con haversine: 1 grado de latitud ≈ 111.2 km', () => {
    expect(distanceMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(111_195, -1);
    expect(distanceMeters(HOME, AT_HOME)).toBeCloseTo(145, -1);
    expect(distanceMeters(HOME, AWAY)).toBeCloseTo(4448, -1);
    expect(formatDistance(145.4)).toBe('145 m');
    expect(formatDistance(4448)).toBe('4.4 km');
  });

  it('zona: en casa, fuera, sin casa y sin ubicación reciente', () => {
    expect(buildContext(inputs({})).zone).toBe('casa');
    expect(buildContext(inputs({ position: AWAY })).zone).toBe('fuera');
    expect(buildContext(inputs({ home: null })).zone).toBe('sin-casa');
    expect(buildContext(inputs({ position: null })).zone).toBe('sin-ubicacion');
    // Una ubicación de hace 45 min ya no dice dónde está el usuario
    expect(buildContext(inputs({ position: point(24.029, -104.6532, LIMITS.positionMaxAgeMin + 15) })).zone).toBe('sin-ubicacion');
    // El límite del radio cuenta como dentro
    expect(buildContext(inputs({ home: { ...HOME, radius: 140 } })).zone).toBe('fuera');
    expect(zoneLabel(buildContext(inputs({ position: AWAY })))).toBe('Fuera de casa (a 4.4 km)');
  });

  it('el último clima solo es "clima de la casa" si se consultó cerca de la casa', () => {
    expect(buildContext(inputs({})).homeTemperature).toBe(22);
    const mazatlan = { ...HOME, latitude: 23.2494, longitude: -106.4111 };
    expect(buildContext(inputs({ weather: weather(30, 5, mazatlan) })).homeClimate).toBeNull();
    // Un clima guardado por una versión anterior (sin fecha) no se usa
    expect(buildContext(inputs({ weather: { ...weather(22), fetchedAt: undefined } })).homeClimate).toBeNull();
  });

  // Escenarios de prueba: variables de contexto → reglas activas
  it.each([
    { scenario: '1. En casa, con internet, clima ideal', input: {}, rules: ['R1'] },
    { scenario: '2. En casa, con internet, calor de 30 °C', input: { weather: weather(30) }, rules: ['R1', 'R2'] },
    { scenario: '3. En casa, con internet, frío de 8 °C', input: { weather: weather(8) }, rules: ['R1', 'R2'] },
    { scenario: '4. En casa SIN internet y calor', input: { online: false, weather: weather(30) }, rules: [] },
    { scenario: '5. En casa, calor, pero el clima es de hace 2 h', input: { weather: weather(30, 120) }, rules: ['R1'] },
    { scenario: '6. Fuera de casa', input: { position: AWAY }, rules: ['R3'] },
    { scenario: '7. Fuera de casa con traslado en curso', input: { position: AWAY, tripActive: true }, rules: [] },
    { scenario: '8. En casa con batería al 15 %', input: { battery: LOW }, rules: ['R1', 'R4'] },
    { scenario: '9. Batería al 15 % pero cargando', input: { battery: { level: 15, charging: true } }, rules: ['R1'] },
    { scenario: '10. Batería justo en el límite (20 %)', input: { battery: { level: 20, charging: false } }, rules: ['R1', 'R4'] },
    { scenario: '11. Navegador sin Battery API', input: { battery: null }, rules: ['R1'] },
    { scenario: '12. Sin casa definida', input: { home: null }, rules: [] },
    { scenario: '13. Fuera, sin internet y batería baja', input: { position: AWAY, online: false, battery: LOW }, rules: ['R3', 'R4'] },
  ])('$scenario → $rules', ({ input, rules }) => {
    expect(activeRules(input as Partial<ContextInputs>)).toEqual(rules);
  });

  it('cada regla informa qué condición falló y con qué valor', () => {
    const { rules } = evaluateRules(buildContext(inputs({ online: false, weather: weather(30) })));
    const r2 = rules.find((rule) => rule.id === 'R2')!;
    expect(r2.conditions.map((c) => c.met)).toEqual([true, false, true, true]);
    expect(r2.conditions[1].value).toBe('Sin conexión');
    expect(r2.conditions[3].value).toBe('30 °C · Peligro de golpe de calor');
  });

  it('prioridad: con batería baja (R4) el clima de la casa se sigue mostrando, pero ya no se actualiza solo', () => {
    const normal = evaluateRules(buildContext(inputs({})));
    expect(normal.decisions).toMatchObject({ homeWeather: true, autoRefreshWeather: true, batterySaver: false });

    const lowBattery = evaluateRules(buildContext(inputs({ battery: LOW })));
    expect(lowBattery.decisions).toMatchObject({ homeWeather: true, autoRefreshWeather: false, batterySaver: true });
    expect(lowBattery.rules[0].note).toContain('R4');
  });
});
