import { MotionLevel, MotionSample, Rotation, TripRating, TripSummary, Vector3 } from '../interfaces';

/** Gravedad estándar (m/s²). */
export const GRAVITY = 9.80665;

/** Límites de intensidad (m/s² sin gravedad): un auto en calle lisa < 1.5; un bache o frenón ≥ 4. */
export const LEVEL_LIMITS = { movimiento: 1.5, sacudida: 4 };

/** Un bache produce varias lecturas seguidas por encima del límite: cuentan como una sola sacudida. */
export const JOLT_GAP_MS = 800;

/** Constante de tiempo del filtro de la gravedad (ms): el nivel sigue la inclinación, no los golpes. */
export const GRAVITY_SMOOTHING_MS = 400;

/** Inclinación a partir de la cual la transportadora ya no está nivelada. */
export const TILT_LIMIT = 20;

export const LEVEL_INFO: Record<MotionLevel, { label: string; color: string }> = {
  calma: { label: 'En calma', color: 'success' },
  movimiento: { label: 'En movimiento', color: 'warning' },
  sacudida: { label: 'Sacudida', color: 'danger' },
};

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** El evento puede traer `null` en ejes o vectores completos (teléfonos sin giroscopio, navegador de PC). */
export function toVector(value: Partial<Record<'x' | 'y' | 'z', number | null>> | null | undefined): Vector3 | null {
  return value && isNumber(value.x) && isNumber(value.y) && isNumber(value.z) ? { x: value.x, y: value.y, z: value.z } : null;
}

export function toRotation(value: Partial<Record<'alpha' | 'beta' | 'gamma', number | null>> | null | undefined): Rotation | null {
  return value && isNumber(value.alpha) && isNumber(value.beta) && isNumber(value.gamma)
    ? { alpha: value.alpha, beta: value.beta, gamma: value.gamma }
    : null;
}

export const magnitude = (v: Vector3) => Math.hypot(v.x, v.y, v.z);

/**
 * Intensidad del movimiento en m/s², sin la gravedad.
 * - Si el sistema entrega la aceleración lineal (`acceleration`), se usa su magnitud.
 * - Si no, se calcula con la que incluye la gravedad: |a| − 9.81 (en reposo da 0, sin importar la inclinación).
 */
export function motionIntensity(sample: Pick<MotionSample, 'acceleration' | 'accelerationIncludingGravity'>): number | null {
  if (sample.acceleration) return magnitude(sample.acceleration);
  if (sample.accelerationIncludingGravity) return Math.abs(magnitude(sample.accelerationIncludingGravity) - GRAVITY);
  return null;
}

export function motionLevel(intensity: number): MotionLevel {
  if (intensity >= LEVEL_LIMITS.sacudida) return 'sacudida';
  if (intensity >= LEVEL_LIMITS.movimiento) return 'movimiento';
  return 'calma';
}

/**
 * Inclinación del teléfono respecto a la horizontal, en grados (0 = boca arriba sobre una superficie plana).
 * Es el ángulo entre el eje Z de la pantalla y la vertical, que marca la gravedad.
 */
export function tiltAngle(gravity: Vector3): number {
  const total = magnitude(gravity);
  if (total === 0) return 0;
  return (Math.acos(Math.min(1, Math.abs(gravity.z) / total)) * 180) / Math.PI;
}

/**
 * Posición de la burbuja de un nivel de burbuja (-1 a 1 en cada eje de la pantalla).
 * La burbuja se va hacia el lado más alto, igual que en un nivel de carpintero.
 */
export function bubbleOffset(gravity: Vector3): { x: number; y: number } {
  const total = magnitude(gravity) || GRAVITY;
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  return { x: clamp(gravity.x / total), y: clamp(-gravity.y / total) };
}

/**
 * Filtro pasa-bajos: separa la gravedad (cambia despacio) de los golpes (cambian rápido).
 * Cada lectura acerca el valor filtrado a la nueva en proporción al tiempo transcurrido.
 */
export function lowPass(previous: Vector3 | null, next: Vector3, intervalMs: number, timeConstantMs = GRAVITY_SMOOTHING_MS): Vector3 {
  if (!previous) return next;
  const k = intervalMs / (timeConstantMs + intervalMs);
  return {
    x: previous.x + k * (next.x - previous.x),
    y: previous.y + k * (next.y - previous.y),
    z: previous.z + k * (next.z - previous.z),
  };
}

/** Lleva la cuenta de un traslado: sacudidas, intensidad máxima y tiempo en calma. */
export class TripTracker {
  private startedAt: number | null = null;
  private lastAt = 0;
  private lastJoltAt = -Infinity;
  private calmMs = 0;
  private measuredMs = 0;
  samples = 0;
  jolts = 0;
  maxIntensity = 0;

  /** Registra una lectura. Devuelve `true` si es el inicio de una sacudida nueva. */
  add(intensity: number, timestamp: number, intervalMs: number): boolean {
    this.startedAt ??= timestamp;
    this.lastAt = timestamp;
    this.samples++;
    this.maxIntensity = Math.max(this.maxIntensity, intensity);

    // Cada lectura representa el tiempo hasta la siguiente (el intervalo que informa el sistema)
    const span = intervalMs > 0 && intervalMs < 1000 ? intervalMs : 16;
    this.measuredMs += span;
    const level = motionLevel(intensity);
    if (level === 'calma') this.calmMs += span;

    if (level === 'sacudida' && timestamp - this.lastJoltAt >= JOLT_GAP_MS) {
      this.lastJoltAt = timestamp;
      this.jolts++;
      return true;
    }
    if (level === 'sacudida') this.lastJoltAt = timestamp;
    return false;
  }

  summary(now = this.lastAt): TripSummary {
    const durationMs = this.startedAt === null ? 0 : Math.max(0, now - this.startedAt);
    const calmPercent = this.measuredMs ? Math.round((this.calmMs / this.measuredMs) * 100) : 100;
    const rating = rateTrip(this.jolts, durationMs, calmPercent, this.maxIntensity);
    return {
      durationMs,
      samples: this.samples,
      jolts: this.jolts,
      maxIntensity: this.maxIntensity,
      calmPercent,
      rating,
      ...TRIP_ADVICE[rating],
    };
  }
}

/** Calificación del traslado según las sacudidas por minuto, el tiempo en calma y la sacudida más fuerte. */
export function rateTrip(jolts: number, durationMs: number, calmPercent: number, maxIntensity: number): TripRating {
  const perMinute = jolts / Math.max(1, durationMs / 60000);
  if (perMinute >= 4 || maxIntensity >= 12 || calmPercent < 50) return 'movido';
  return perMinute < 1 && calmPercent >= 70 ? 'tranquilo' : 'regular';
}

const TRIP_ADVICE: Record<TripRating, { title: string; advice: string[] }> = {
  tranquilo: {
    title: 'Traslado tranquilo',
    advice: ['Tu cuyo viajó sin sacudidas fuertes.', 'Al llegar, ofrécele agua y heno para que se relaje.'],
  },
  regular: {
    title: 'Algunas sacudidas',
    advice: [
      'Sujeta la transportadora con el cinturón de seguridad o en el piso del auto, no en el asiento.',
      'Pon una toalla y heno en el fondo: amortiguan los golpes y le dan algo que comer.',
    ],
  },
  movido: {
    title: 'Traslado muy movido',
    advice: [
      'Las sacudidas estresan mucho a los cuyos. Déjalo descansar en un lugar tranquilo al llegar.',
      'Revisa que coma y beba en las próximas horas: un cuyo que deja de comer necesita veterinario.',
      'En el próximo viaje, maneja más despacio en baches y sujeta bien la transportadora.',
    ],
  },
};

/** Duración en formato m:ss. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}
