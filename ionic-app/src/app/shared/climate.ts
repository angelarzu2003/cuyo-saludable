import { ClimateAssessment, ClimateLevel, WeatherReport } from '../interfaces';

/**
 * Qué tan adecuado es el clima para un cuyo (cobaya).
 * Los cuyos no sudan: toleran mal el calor (golpe de calor desde ~27-28 °C, peor con humedad alta)
 * y también las corrientes frías. La temperatura ideal está entre 18 y 24 °C.
 */
const LEVELS: Record<ClimateLevel, { title: string; color: string }> = {
  frio: { title: 'Frío: riesgo para tu cuyo', color: 'danger' },
  fresco: { title: 'Fresco: abriga su espacio', color: 'warning' },
  ideal: { title: 'Temperatura ideal', color: 'success' },
  calor: { title: 'Calor: vigila a tu cuyo', color: 'warning' },
  peligro: { title: 'Peligro de golpe de calor', color: 'danger' },
};

/**
 * Temperatura que "siente" el cuyo: con humedad alta (≥ 70 %) y calor (≥ 24 °C)
 * se suman 2 °C, porque le cuesta más eliminar el calor.
 */
export function effectiveTemperature(temperature: number, humidity: number): number {
  return humidity >= 70 && temperature >= 24 ? temperature + 2 : temperature;
}

export function climateLevel(effective: number): ClimateLevel {
  if (effective < 12) return 'frio';
  if (effective < 18) return 'fresco';
  if (effective < 25) return 'ideal';
  if (effective < 28) return 'calor';
  return 'peligro';
}

/** Nivel de riesgo y recomendaciones según el clima actual y la máxima/mínima del día. */
export function assessClimate(weather: Pick<WeatherReport, 'temperature' | 'humidity' | 'todayMax' | 'todayMin'>): ClimateAssessment {
  const level = climateLevel(effectiveTemperature(weather.temperature, weather.humidity));
  const advice: string[] = [];

  switch (level) {
    case 'peligro':
      advice.push('Lleva a tu cuyo a un lugar fresco, con sombra y ventilado, lejos del sol directo.');
      advice.push('Dale agua fresca y verduras con mucha agua, como pepino o lechuga romana.');
      advice.push('Si respira rápido, está decaído o no se mueve, busca un veterinario de inmediato.');
      break;
    case 'calor':
      advice.push('Mantén su jaula a la sombra y revisa que el bebedero esté lleno.');
      advice.push('Puedes poner una botella de agua congelada envuelta en una toalla dentro de su jaula.');
      break;
    case 'ideal':
      advice.push('El clima es adecuado: mantén su rutina normal de heno, agua y verduras.');
      break;
    case 'fresco':
      advice.push('Agrega heno extra a su casita: lo usa para abrigarse.');
      advice.push('Evita las corrientes de aire y el piso frío.');
      break;
    case 'frio':
      advice.push('Lleva a tu cuyo al interior de la casa, en un lugar sin corrientes de aire.');
      advice.push('Dale heno abundante para que se abrigue y revisa que el agua no esté helada.');
      break;
  }

  // Aviso por lo que va a pasar hoy, aunque ahora el clima esté bien
  if (level !== 'peligro' && weather.todayMax >= 28) {
    advice.push(`Hoy la máxima llegará a ${Math.round(weather.todayMax)} °C: prepara sombra y agua fresca para las horas de más calor.`);
  }
  if (level !== 'frio' && weather.todayMin <= 10) {
    advice.push(`Esta noche bajará a ${Math.round(weather.todayMin)} °C: abriga su espacio antes de que oscurezca.`);
  }

  return { level, ...LEVELS[level], advice };
}

/** Descripción del clima a partir del código WMO que devuelve Open-Meteo. */
export function weatherDescription(code: number): string {
  if (code === 0) return 'Despejado';
  if (code <= 3) return 'Parcialmente nublado';
  if (code <= 48) return 'Niebla';
  if (code <= 57) return 'Llovizna';
  if (code <= 67) return 'Lluvia';
  if (code <= 77) return 'Nieve';
  if (code <= 82) return 'Chubascos';
  if (code <= 86) return 'Nevadas';
  return 'Tormenta';
}

/** Coordenada en grados, minutos y segundos, ej. 12° 2' 46.1" S. */
export function toDms(value: number, isLatitude: boolean): string {
  const hemisphere = isLatitude ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'O';
  const abs = Math.abs(value);
  const degrees = Math.floor(abs);
  const minutes = Math.floor((abs - degrees) * 60);
  const seconds = ((abs - degrees) * 60 - minutes) * 60;
  return `${degrees}° ${minutes}' ${seconds.toFixed(1)}" ${hemisphere}`;
}
