import { buildMotionChart } from './motion-chart.component';
import {
  bubbleOffset,
  formatDuration,
  GRAVITY,
  lowPass,
  motionIntensity,
  motionLevel,
  rateTrip,
  tiltAngle,
  toRotation,
  toVector,
  TripTracker,
} from './motion';

describe('Sensores de movimiento (cálculos)', () => {
  it('descarta lecturas incompletas: el navegador de una PC entrega ejes en null', () => {
    expect(toVector({ x: 1, y: 2, z: 3 })).toEqual({ x: 1, y: 2, z: 3 });
    expect(toVector({ x: null, y: null, z: null })).toBeNull();
    expect(toVector(null)).toBeNull();
    expect(toRotation({ alpha: 10, beta: Number.NaN, gamma: 0 })).toBeNull();
  });

  it('intensidad: usa la aceleración lineal y, si no hay, |a con gravedad| − 9.81', () => {
    expect(motionIntensity({ acceleration: { x: 3, y: 4, z: 0 }, accelerationIncludingGravity: { x: 0, y: 0, z: 30 } })).toBe(5);
    // En reposo, aunque el teléfono esté inclinado, la intensidad es 0
    const tilted = { x: GRAVITY * Math.sin(0.5), y: 0, z: GRAVITY * Math.cos(0.5) };
    expect(motionIntensity({ acceleration: null, accelerationIncludingGravity: tilted })).toBeCloseTo(0, 6);
    expect(motionIntensity({ acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: GRAVITY + 6 } })).toBeCloseTo(6, 6);
    expect(motionIntensity({ acceleration: null, accelerationIncludingGravity: null })).toBeNull();
  });

  it('clasifica el movimiento en calma, movimiento y sacudida (límites incluidos)', () => {
    expect(motionLevel(0)).toBe('calma');
    expect(motionLevel(1.49)).toBe('calma');
    expect(motionLevel(1.5)).toBe('movimiento');
    expect(motionLevel(3.99)).toBe('movimiento');
    expect(motionLevel(4)).toBe('sacudida');
  });

  it('inclinación: 0° boca arriba, 90° de pie, 45° a medio camino', () => {
    expect(tiltAngle({ x: 0, y: 0, z: GRAVITY })).toBeCloseTo(0, 6);
    expect(tiltAngle({ x: 0, y: GRAVITY, z: 0 })).toBeCloseTo(90, 6);
    expect(tiltAngle({ x: 5, y: 0, z: 5 })).toBeCloseTo(45, 6);
    // Boca abajo también cuenta como plano (0°)
    expect(tiltAngle({ x: 0, y: 0, z: -GRAVITY })).toBeCloseTo(0, 6);
  });

  it('la burbuja se va hacia el lado más alto', () => {
    // Borde derecho más bajo: el sensor marca x negativa → la burbuja va a la izquierda
    expect(bubbleOffset({ x: -3, y: 0, z: 9 }).x).toBeLessThan(0);
    // Parte de arriba levantada: y positiva → la burbuja sube (y de pantalla negativa)
    expect(bubbleOffset({ x: 0, y: 3, z: 9 }).y).toBeLessThan(0);
    // Nivelado: la burbuja queda en el centro
    const centered = bubbleOffset({ x: 0, y: 0, z: GRAVITY });
    expect(Math.hypot(centered.x, centered.y)).toBe(0);
  });

  it('filtro de la gravedad: sigue una inclinación sostenida, pero un golpe corto casi no lo mueve', () => {
    const flat = { x: 0, y: 0, z: GRAVITY };
    let gravity = lowPass(null, flat, 16);
    expect(gravity).toEqual(flat);

    // Bache de 4 lecturas (64 ms) con un golpe lateral de 8 m/s²
    for (let i = 0; i < 4; i++) gravity = lowPass(gravity, { x: 8, y: 0, z: GRAVITY }, 16);
    expect(tiltAngle(gravity)).toBeLessThan(10);

    // Inclinación sostenida de 30° durante 2 s: el filtro llega a ella
    const tilted = { x: GRAVITY * Math.sin(Math.PI / 6), y: 0, z: GRAVITY * Math.cos(Math.PI / 6) };
    for (let i = 0; i < 125; i++) gravity = lowPass(gravity, tilted, 16);
    expect(tiltAngle(gravity)).toBeCloseTo(30, 0);
  });

  it('un bache de varias lecturas seguidas cuenta como una sola sacudida', () => {
    const trip = new TripTracker();
    let t = 0;
    const feed = (intensity: number, count: number) => {
      const starts: boolean[] = [];
      for (let i = 0; i < count; i++) starts.push(trip.add(intensity, (t += 16), 16));
      return starts.filter(Boolean).length;
    };

    expect(feed(0.3, 100)).toBe(0); // 1.6 s en calma
    expect(feed(6, 20)).toBe(1); // bache: 20 lecturas → 1 sacudida
    expect(feed(0.3, 60)).toBe(0); // 0.96 s de calma
    expect(feed(9, 5)).toBe(1); // segundo bache, ya pasaron más de 800 ms

    const summary = trip.summary();
    expect(summary.jolts).toBe(2);
    expect(summary.maxIntensity).toBe(9);
    expect(summary.samples).toBe(185);
    expect(summary.calmPercent).toBe(86);
  });

  it('califica el traslado', () => {
    expect(rateTrip(0, 120000, 95, 2)).toBe('tranquilo');
    expect(rateTrip(3, 120000, 80, 6)).toBe('regular');
    expect(rateTrip(10, 120000, 60, 8)).toBe('movido'); // 5 por minuto
    expect(rateTrip(1, 600000, 90, 14)).toBe('movido'); // una sacudida muy fuerte
    expect(rateTrip(0, 60000, 40, 3)).toBe('movido'); // casi todo el tiempo moviéndose
    expect(new TripTracker().summary()).toMatchObject({ jolts: 0, durationMs: 0, rating: 'tranquilo' });
  });

  it('duración en m:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65_400)).toBe('1:05');
  });

  it('gráfica: los puntos nuevos quedan a la derecha y las líneas límite en su altura', () => {
    const chart = buildMotionChart([0, 10]);
    expect(chart.line).toBe('M315.9,110.0 L320.0,0.0');
    expect(chart.sacudidaY).toBeCloseTo(66, 6); // 4 de 10 m/s² → 40 % de 110 px desde abajo
    expect(chart.movimientoY).toBeCloseTo(93.5, 6);
    expect(buildMotionChart([25]).line).toBe('M320.0,0.0'); // lo que pasa de 10 se dibuja en el borde
  });
});
