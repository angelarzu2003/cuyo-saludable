/** Vector en los tres ejes del teléfono (m/s²). */
export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** Giro o inclinación en los tres ejes (alpha: Z, beta: X, gamma: Y). */
export interface Rotation {
  alpha: number;
  beta: number;
  gamma: number;
}

/** Una lectura del evento `devicemotion` (acelerómetro + giroscopio), ya validada. */
export interface MotionSample {
  /** Aceleración que mide el sensor, incluida la gravedad (en reposo y boca arriba: z ≈ 9.81). */
  accelerationIncludingGravity: Vector3 | null;
  /** Aceleración sin la gravedad: solo el movimiento del teléfono. */
  acceleration: Vector3 | null;
  /** Velocidad de giro del giroscopio, en grados por segundo. */
  rotationRate: Rotation | null;
  /** Cada cuántos milisegundos entrega el sistema una lectura. */
  interval: number;
  timestamp: number;
}

/** Qué tan movido va el traslado en este momento. */
export type MotionLevel = 'calma' | 'movimiento' | 'sacudida';

/** Por qué no se pueden leer los sensores. */
export type MotionErrorKind = 'unsupported' | 'insecure' | 'denied' | 'no-data';

export type TripRating = 'tranquilo' | 'regular' | 'movido';

/** Resumen de un traslado medido con los sensores. */
export interface TripSummary {
  durationMs: number;
  samples: number;
  /** Sacudidas fuertes (≥ 4 m/s²), contadas con una separación mínima entre ellas. */
  jolts: number;
  /** Mayor intensidad de movimiento registrada (m/s²). */
  maxIntensity: number;
  /** Porcentaje del tiempo en calma. */
  calmPercent: number;
  rating: TripRating;
  title: string;
  advice: string[];
}
