import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Device } from '@capacitor/device';
import { ConnectivityService } from '../core/connectivity.service';
import { StorageService } from '../core/storage.service';
import { BatteryState, HomeZone } from '../interfaces';
import { buildContext, evaluateRules, LIMITS } from '../shared/context-rules';
import { LocationService } from './location.service';
import { MotionService } from './motion.service';
import { WeatherService } from './weather.service';

const HOME_KEY = 'homeZone';
/** Cada cuánto se revisan solas la batería y la hora (para saber si el clima o la ubicación envejecieron). */
const TICK_MS = 30_000;
/** Cada cuánto se vuelve a leer la ubicación si la app está abierta. */
const AUTO_REFRESH_MS = 5 * 60_000;
/** Dos actualizaciones seguidas no se hacen con menos de este tiempo (salvo que el usuario lo pida). */
const MIN_REFRESH_GAP_MS = 20_000;

/**
 * Contexto de la app y reglas de decisión.
 *
 * Junta 5 variables de contexto (conexión, zona, clima de la casa, batería y traslado) en un signal
 * `context`; las reglas (`shared/context-rules.ts`) se recalculan solas cada vez que una variable cambia.
 * Las páginas leen `decisions` para mostrar u ocultar funciones.
 */
@Injectable({ providedIn: 'root' })
export class ContextService {
  private connectivity = inject(ConnectivityService);
  private location = inject(LocationService);
  private weather = inject(WeatherService);
  private motion = inject(MotionService);
  private storage = inject(StorageService);

  /** La casa de los cuyos (punto + radio). Solo se guarda en este dispositivo. */
  readonly home = signal<HomeZone | null>(this.storage.get<HomeZone>(HOME_KEY));
  readonly battery = signal<BatteryState | null>(null);
  readonly isRefreshing = signal(false);
  readonly lastRefresh = signal<string | null>(null);
  /** "Ahora", actualizado cada 30 s: así un clima o una ubicación viejos dejan de contar sin esperar otro evento. */
  private readonly now = signal(Date.now());
  private lastRefreshAt = 0;

  readonly context = computed(() =>
    buildContext({
      online: this.connectivity.isOnline(),
      position: this.location.lastPosition(),
      home: this.home(),
      weather: this.weather.last(),
      battery: this.battery(),
      tripActive: this.motion.isRunning(),
      now: this.now(),
    }),
  );
  readonly evaluation = computed(() => evaluateRules(this.context()));
  readonly rules = computed(() => this.evaluation().rules);
  readonly decisions = computed(() => this.evaluation().decisions);
  readonly activeRules = computed(() => this.rules().filter((rule) => rule.active));

  constructor() {
    // R4: el modo traslado obedece al ahorro de batería
    effect(() => this.motion.saverMode.set(this.decisions().batterySaver));

    // R1: mientras la regla esté activa (y R4 no la pause), el clima de la casa se mantiene al día
    effect(() => {
      const { autoRefreshWeather } = this.decisions();
      const age = this.context().homeWeatherAgeMin;
      if (autoRefreshWeather && (age === null || age >= LIMITS.autoRefreshMin)) {
        void this.refreshHomeWeather();
      }
    });

    setInterval(() => {
      this.now.set(Date.now());
      void this.readBattery();
    }, TICK_MS);
    setInterval(() => void this.refresh(), AUTO_REFRESH_MS);
  }

  /**
   * Vuelve a leer las variables que no avisan solas: batería y ubicación (sin mostrar diálogos de permiso).
   * La conexión y el traslado ya son signals que cambian solos.
   */
  async refresh(force = false) {
    if (this.isRefreshing() || (!force && Date.now() - this.lastRefreshAt < MIN_REFRESH_GAP_MS)) return;
    this.isRefreshing.set(true);
    this.lastRefreshAt = Date.now();
    try {
      await this.readBattery();
      // Solo si el permiso ya está concedido: el contexto nunca debe hacer aparecer el diálogo
      if ((await this.location.checkPermission()) === 'granted') {
        await this.location.getCurrentPosition().catch(() => undefined);
      }
      this.now.set(Date.now());
      if (force && this.decisions().autoRefreshWeather) await this.refreshHomeWeather(true);
    } finally {
      this.isRefreshing.set(false);
      this.lastRefresh.set(new Date().toISOString());
    }
  }

  /** Guarda la ubicación actual como la casa de los cuyos. */
  saveHome(radius: number) {
    const position = this.location.lastPosition();
    if (!position) return false;
    const home: HomeZone = { latitude: position.latitude, longitude: position.longitude, radius, savedAt: new Date().toISOString() };
    this.storage.set(HOME_KEY, home);
    this.home.set(home);
    return true;
  }

  setRadius(radius: number) {
    const home = this.home();
    if (!home) return;
    const updated = { ...home, radius };
    this.storage.set(HOME_KEY, updated);
    this.home.set(updated);
  }

  removeHome() {
    this.storage.remove(HOME_KEY);
    this.home.set(null);
  }

  async readBattery() {
    try {
      const info = await Device.getBatteryInfo();
      this.battery.set(
        typeof info.batteryLevel === 'number' && info.batteryLevel >= 0
          ? { level: Math.round(info.batteryLevel * 100), charging: !!info.isCharging }
          : null,
      );
    } catch {
      // Navegadores sin Battery API (Firefox, Safari): la variable queda "No disponible" y R4 no aplica
      this.battery.set(null);
    }
  }

  private weatherRequest: Promise<void> | null = null;

  /** Clima en la ubicación actual (que está dentro de la casa). Si falla, las reglas siguen con el último. */
  private refreshHomeWeather(force = false): Promise<void> {
    if (this.weatherRequest && !force) return this.weatherRequest;
    const position = this.location.lastPosition();
    if (!position) return Promise.resolve();
    this.weatherRequest = this.weather
      .getWeather(position)
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => (this.weatherRequest = null));
    return this.weatherRequest;
  }
}
