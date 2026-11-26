import { ClimateAssessment } from './location.interface';

/** Zona donde viven los cuyos: un punto y un radio alrededor (se guarda solo en el dispositivo). */
export interface HomeZone {
  latitude: number;
  longitude: number;
  /** Radio de la zona en metros. */
  radius: number;
  savedAt: string;
}

/**
 * Dónde está el usuario respecto a la casa de sus cuyos.
 * - `casa`: dentro del radio. `fuera`: fuera del radio.
 * - `sin-casa`: todavía no se ha guardado la casa. `sin-ubicacion`: no hay ubicación reciente.
 */
export type ZoneStatus = 'casa' | 'fuera' | 'sin-casa' | 'sin-ubicacion';

export interface BatteryState {
  /** Porcentaje de 0 a 100. */
  level: number;
  charging: boolean;
}

/** Las variables de contexto que leen las reglas, ya calculadas. */
export interface AppContext {
  /** Variable 1: conexión a Internet / al servidor. */
  online: boolean;
  /** Variable 2: zona según la ubicación GPS. */
  zone: ZoneStatus;
  distanceToHome: number | null;
  /** Minutos desde la última ubicación (null si no hay). */
  positionAgeMin: number | null;
  /** Variable 3: clima de la casa (solo si el último clima consultado es de la zona de la casa). */
  homeClimate: ClimateAssessment | null;
  homeTemperature: number | null;
  /** Minutos desde que se consultó ese clima. */
  homeWeatherAgeMin: number | null;
  /** Variable 4: batería (null si el dispositivo o el navegador no la informan). */
  battery: BatteryState | null;
  /** Variable 5: hay un traslado midiéndose con los sensores. */
  tripActive: boolean;
}

export type RuleId = 'R1' | 'R2' | 'R3' | 'R4';

/** Una condición de una regla, con el valor real que se comparó. */
export interface RuleCondition {
  label: string;
  met: boolean;
  value: string;
}

export interface RuleResult {
  id: RuleId;
  name: string;
  /** Qué hace la app cuando la regla se cumple. */
  action: string;
  active: boolean;
  /** Todas deben cumplirse (Y lógico). */
  conditions: RuleCondition[];
  /** Aviso cuando otra regla de mayor prioridad anula parte de esta. */
  note?: string;
}

/** Lo que la app cambia según las reglas activas. */
export interface ContextDecisions {
  /** R1: el clima de la casa se muestra en Mis cuyos. */
  homeWeather: boolean;
  /** R1 sin R4: el clima de la casa se actualiza solo. */
  autoRefreshWeather: boolean;
  /** R2: alerta de calor o frío en Mis cuyos. */
  climateAlert: boolean;
  /** R3: sugerir el modo traslado. */
  suggestTrip: boolean;
  /** R4: ahorro de batería (sin mapa, traslado sin gráfica ni vibración). */
  batterySaver: boolean;
}

export interface RulesEvaluation {
  rules: RuleResult[];
  decisions: ContextDecisions;
}
