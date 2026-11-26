/** Estado del permiso de ubicación tal como lo muestra la app. */
export type LocationPermission = 'granted' | 'denied' | 'prompt';

/** Por qué no se pudo obtener la ubicación (cada caso tiene su mensaje y su solución). */
export type LocationErrorKind = 'denied' | 'disabled' | 'timeout' | 'unavailable';

/** Una lectura de ubicación del dispositivo (GPS, red o navegador). */
export interface GeoPoint {
  latitude: number;
  longitude: number;
  /** Precisión horizontal en metros (radio del círculo de error). */
  accuracy: number;
  altitude: number | null;
  /** Momento de la lectura (milisegundos desde 1970). */
  timestamp: number;
}

/** Clima actual y del día en la ubicación (Open-Meteo). */
export interface WeatherReport {
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  todayMax: number;
  todayMin: number;
  weatherCode: number;
  /** Hora local de la medición, ej. "2026-11-16T10:00". */
  time: string;
  latitude: number;
  longitude: number;
  /** Cuándo se consultó (ISO). Lo usan las reglas de contexto para saber si el clima está al día. */
  fetchedAt?: string;
}

/** Qué tan adecuado es el clima para un cuyo. */
export type ClimateLevel = 'frio' | 'fresco' | 'ideal' | 'calor' | 'peligro';

export interface ClimateAssessment {
  level: ClimateLevel;
  title: string;
  /** Color de Ionic para la insignia (success, warning, danger…). */
  color: string;
  advice: string[];
}
