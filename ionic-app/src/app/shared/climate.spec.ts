import { assessClimate, climateLevel, effectiveTemperature, toDms } from './climate';

const day = { todayMax: 22, todayMin: 14 };

describe('Clima para los cuyos', () => {
  it('clasifica la temperatura en los 5 niveles', () => {
    expect([8, 15, 21, 26, 30].map(climateLevel)).toEqual(['frio', 'fresco', 'ideal', 'calor', 'peligro']);
  });

  it('respeta los límites: 18 °C ya es ideal y 28 °C ya es peligro', () => {
    expect(climateLevel(17.9)).toBe('fresco');
    expect(climateLevel(18)).toBe('ideal');
    expect(climateLevel(27.9)).toBe('calor');
    expect(climateLevel(28)).toBe('peligro');
  });

  it('la humedad alta con calor suma 2 °C (al cuyo le cuesta más eliminar el calor)', () => {
    expect(effectiveTemperature(26, 80)).toBe(28);
    expect(effectiveTemperature(26, 50)).toBe(26);
    expect(effectiveTemperature(15, 90)).toBe(15); // con frío la humedad no suma
    expect(assessClimate({ temperature: 26, humidity: 80, ...day }).level).toBe('peligro');
  });

  it('en peligro de calor recomienda sombra, agua y veterinario', () => {
    const result = assessClimate({ temperature: 31, humidity: 40, ...day, todayMax: 33 });

    expect(result.color).toBe('danger');
    expect(result.advice.join(' ')).toMatch(/sombra/);
    expect(result.advice.join(' ')).toMatch(/veterinario/);
  });

  it('avisa si hoy hará calor o frío aunque ahora el clima sea ideal', () => {
    const result = assessClimate({ temperature: 21, humidity: 50, todayMax: 30, todayMin: 8 });

    expect(result.level).toBe('ideal');
    expect(result.advice.some((tip) => tip.includes('máxima llegará a 30 °C'))).toBe(true);
    expect(result.advice.some((tip) => tip.includes('bajará a 8 °C'))).toBe(true);
  });

  it('convierte coordenadas a grados, minutos y segundos con su hemisferio', () => {
    expect(toDms(-12.046374, true)).toBe(`12° 2' 46.9" S`);
    expect(toDms(-77.042793, false)).toBe(`77° 2' 34.1" O`);
    expect(toDms(24.0277, true)).toMatch(/ N$/);
  });
});
