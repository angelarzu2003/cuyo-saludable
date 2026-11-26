import { Injectable, signal } from '@angular/core';
import { PluginListenerHandle } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';
import { AccelListenerEvent, Motion, OrientationListenerEvent } from '@capacitor/motion';
import { MotionErrorKind, MotionLevel, MotionSample, Rotation, TripSummary, Vector3 } from '../interfaces';
import { lowPass, motionIntensity, motionLevel, toRotation, toVector, TripTracker } from '../shared/motion';

/** Puntos que guarda la gráfica en vivo (uno cada 100 ms → los últimos 8 segundos). */
export const HISTORY_SIZE = 80;
/** La pantalla se actualiza 10 veces por segundo, aunque el sensor entregue ~60 lecturas. */
const UI_INTERVAL_MS = 100;
/** Con ahorro de batería (regla R4 de contexto) solo 2 veces por segundo. */
const SAVER_UI_INTERVAL_MS = 500;
/** Si en este tiempo no llega ninguna lectura válida, el dispositivo no tiene el sensor. */
export const NO_DATA_TIMEOUT_MS = 3000;

export class MotionError extends Error {
  constructor(
    readonly kind: MotionErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<MotionErrorKind, string> = {
  unsupported: 'Este navegador no puede leer los sensores de movimiento.',
  insecure: 'Los sensores solo funcionan en una conexión segura (https) o en la app instalada.',
  denied: 'No diste permiso para usar los sensores de movimiento.',
  'no-data': 'Este dispositivo no tiene acelerómetro o no entregó lecturas.',
};

/** Contrato de iOS 13+: hay que pedir permiso para los eventos de movimiento. */
type MotionPermissionApi = { requestPermission?: () => Promise<'granted' | 'denied'> };

/**
 * Sensores de movimiento con @capacitor/motion:
 * - `accel` = evento `devicemotion`: acelerómetro (con y sin gravedad) y giroscopio.
 * - `orientation` = evento `deviceorientation`: ángulos alpha, beta y gamma.
 * Con las lecturas mide las sacudidas de un traslado y vibra (@capacitor/haptics) cuando hay una fuerte.
 */
@Injectable({ providedIn: 'root' })
export class MotionService {
  readonly isRunning = signal(false);
  readonly sample = signal<MotionSample | null>(null);
  readonly orientation = signal<Rotation | null>(null);
  /** Gravedad filtrada (sin golpes): con ella se calcula la inclinación de la transportadora. */
  readonly gravity = signal<Vector3 | null>(null);
  readonly intensity = signal(0);
  readonly level = signal<MotionLevel>('calma');
  /** Intensidad de los últimos segundos, para la gráfica. */
  readonly history = signal<number[]>([]);
  /** Lecturas por segundo que entrega el sensor. */
  readonly frequency = signal(0);
  readonly summary = signal<TripSummary | null>(null);
  readonly vibrateOnJolt = signal(true);
  /** Lo activa la regla R4 (batería baja): sin vibración y menos actualizaciones de pantalla. */
  readonly saverMode = signal(false);

  private handles: PluginListenerHandle[] = [];
  private tracker = new TripTracker();
  private noDataTimer: ReturnType<typeof setTimeout> | null = null;
  private lastUiAt = 0;
  /** La mayor intensidad desde la última actualización de la pantalla (para no perder un pico). */
  private windowPeak = 0;
  private onNoData: ((error: MotionError) => void) | null = null;
  private smoothGravity: Vector3 | null = null;

  /**
   * Empieza a leer los sensores. Rechaza con `MotionError` si no hay soporte o permiso.
   * `onNoData` se llama si después de 3 s no llegó ninguna lectura (el sensor no existe).
   */
  async start(onNoData?: (error: MotionError) => void) {
    if (this.isRunning()) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      throw new MotionError('unsupported', MESSAGES.unsupported);
    }
    // Los navegadores solo entregan estos eventos en contextos seguros (https, localhost o la app)
    if (!window.isSecureContext) throw new MotionError('insecure', MESSAGES.insecure);

    const permissionApi = DeviceMotionEvent as unknown as MotionPermissionApi;
    if (typeof permissionApi.requestPermission === 'function') {
      const answer = await permissionApi.requestPermission().catch(() => 'denied');
      if (answer !== 'granted') throw new MotionError('denied', MESSAGES.denied);
    }

    this.tracker = new TripTracker();
    this.summary.set(null);
    this.history.set([]);
    this.sample.set(null);
    this.orientation.set(null);
    this.gravity.set(null);
    this.smoothGravity = null;
    this.lastUiAt = 0;
    this.windowPeak = 0;
    this.onNoData = onNoData ?? null;

    this.handles = await Promise.all([
      Motion.addListener('accel', (event) => this.handleMotion(event)),
      Motion.addListener('orientation', (event) => this.handleOrientation(event)),
    ]);
    this.isRunning.set(true);
    this.noDataTimer = setTimeout(() => this.failNoData(), NO_DATA_TIMEOUT_MS);
  }

  /** Deja de leer los sensores y guarda el resumen del traslado. */
  async stop() {
    this.clearNoDataTimer();
    await Promise.all(this.handles.map((handle) => handle.remove()));
    this.handles = [];
    if (this.isRunning() && this.tracker.samples > 0) this.summary.set(this.tracker.summary());
    this.isRunning.set(false);
  }

  /** Resumen mientras el traslado sigue en curso. */
  liveSummary(): TripSummary {
    return this.tracker.summary();
  }

  private handleMotion(event: AccelListenerEvent) {
    const sample: MotionSample = {
      accelerationIncludingGravity: toVector(event.accelerationIncludingGravity),
      acceleration: toVector(event.acceleration),
      rotationRate: toRotation(event.rotationRate),
      interval: typeof event.interval === 'number' ? event.interval : 0,
      timestamp: Date.now(),
    };
    const intensity = motionIntensity(sample);
    if (intensity === null) return; // Lectura vacía: así llegan en PCs sin acelerómetro
    this.clearNoDataTimer();

    if (this.tracker.add(intensity, sample.timestamp, sample.interval) && this.vibrateOnJolt() && !this.saverMode()) {
      // En la web usa navigator.vibrate; si el dispositivo no vibra, no pasa nada
      Haptics.vibrate({ duration: 300 }).catch(() => undefined);
    }

    if (sample.accelerationIncludingGravity) {
      this.smoothGravity = lowPass(this.smoothGravity, sample.accelerationIncludingGravity, sample.interval || 16);
    }
    this.windowPeak = Math.max(this.windowPeak, intensity);
    if (sample.timestamp - this.lastUiAt < (this.saverMode() ? SAVER_UI_INTERVAL_MS : UI_INTERVAL_MS)) return;
    this.lastUiAt = sample.timestamp;
    this.sample.set(sample);
    this.gravity.set(this.smoothGravity);
    this.intensity.set(this.windowPeak);
    this.level.set(motionLevel(this.windowPeak));
    this.history.update((points) => [...points, this.windowPeak].slice(-HISTORY_SIZE));
    if (sample.interval > 0) this.frequency.set(Math.round(1000 / sample.interval));
    this.windowPeak = 0;
  }

  private handleOrientation(event: OrientationListenerEvent) {
    // Ojo: la documentación del plugin dice "grados por segundo", pero son los ÁNGULOS
    // del evento deviceorientation (alpha 0 a 360, beta -180 a 180, gamma -90 a 90)
    const rotation = toRotation(event);
    if (rotation) this.orientation.set(rotation);
  }

  private async failNoData() {
    await this.stop();
    this.onNoData?.(new MotionError('no-data', MESSAGES['no-data']));
  }

  private clearNoDataTimer() {
    if (this.noDataTimer) clearTimeout(this.noDataTimer);
    this.noDataTimer = null;
  }
}
