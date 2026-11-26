import { TestBed } from '@angular/core/testing';
import { Device } from '@capacitor/device';
import { Geolocation } from '@capacitor/geolocation';
import { ConnectivityService } from '../core/connectivity.service';
import { ContextService } from './context.service';
import { LocationService } from './location.service';
import { MotionService } from './motion.service';
import { WeatherService } from './weather.service';

vi.mock('@capacitor/device', () => ({ Device: { getBatteryInfo: vi.fn() } }));
vi.mock('@capacitor/geolocation', () => ({
  Geolocation: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), getCurrentPosition: vi.fn() },
}));

const HOME_POSITION = { timestamp: Date.now(), coords: { latitude: 24.0277, longitude: -104.6532, accuracy: 10, altitude: null } };

describe('ContextService (variables de contexto y reglas en vivo)', () => {
  let context: ContextService;
  let weather: WeatherService;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(Device.getBatteryInfo).mockResolvedValue({ batteryLevel: 0.8, isCharging: false });
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    vi.mocked(Geolocation.getCurrentPosition).mockResolvedValue({ ...HOME_POSITION, timestamp: Date.now() } as never);
    weather = TestBed.inject(WeatherService);
    // El clima no sale a internet en las pruebas
    vi.spyOn(weather, 'getWeather').mockImplementation(async (point) => {
      const report = {
        temperature: 30,
        apparentTemperature: 31,
        humidity: 40,
        todayMax: 32,
        todayMin: 18,
        weatherCode: 0,
        time: '2026-11-20T13:00',
        latitude: point.latitude,
        longitude: point.longitude,
        fetchedAt: new Date().toISOString(),
      };
      weather.last.set(report);
      return report;
    });
    context = TestBed.inject(ContextService);
    TestBed.inject(ConnectivityService).markOnline();
  });

  it('lee la batería como porcentaje', async () => {
    await context.readBattery();
    expect(context.battery()).toEqual({ level: 80, charging: false });

    vi.mocked(Device.getBatteryInfo).mockRejectedValue(new Error('Device API not available in this browser'));
    await context.readBattery();
    expect(context.battery()).toBeNull();
  });

  it('al actualizar, solo lee la ubicación si el permiso ya está concedido (nunca muestra el diálogo)', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' });
    await context.refresh(true);
    expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
    expect(Geolocation.requestPermissions).not.toHaveBeenCalled();

    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    await context.refresh(true);
    expect(Geolocation.getCurrentPosition).toHaveBeenCalled();
  });

  it('guardar la casa activa R1 y la regla trae sola el clima de la casa; con calor se activa R2', async () => {
    await context.refresh(true);
    expect(context.saveHome(300)).toBe(true);
    expect(JSON.parse(localStorage.getItem('homeZone')!).radius).toBe(300);

    TestBed.tick(); // ejecuta los efectos: R1 activa → pide el clima
    await vi.waitFor(() => expect(weather.getWeather).toHaveBeenCalled());
    TestBed.tick();

    expect(context.activeRules().map((rule) => rule.id)).toEqual(['R1', 'R2']);
    expect(context.context().homeTemperature).toBe(30);
  });

  it('sin conexión se apagan R1 y R2', async () => {
    await context.refresh(true);
    context.saveHome(300);
    TestBed.tick();
    await vi.waitFor(() => expect(context.context().homeTemperature).toBe(30));

    TestBed.inject(ConnectivityService).markOffline('sin-internet');
    expect(context.activeRules()).toEqual([]);
  });

  it('batería baja (R4) pone el modo traslado en ahorro', async () => {
    const motion = TestBed.inject(MotionService);
    vi.mocked(Device.getBatteryInfo).mockResolvedValue({ batteryLevel: 0.12, isCharging: false });
    await context.readBattery();
    TestBed.tick();

    expect(context.decisions().batterySaver).toBe(true);
    expect(motion.saverMode()).toBe(true);

    vi.mocked(Device.getBatteryInfo).mockResolvedValue({ batteryLevel: 0.12, isCharging: true });
    await context.readBattery();
    TestBed.tick();
    expect(motion.saverMode()).toBe(false);
  });

  it('quitar la casa desactiva las reglas de zona', async () => {
    await context.refresh(true);
    context.saveHome(300);
    context.removeHome();
    expect(localStorage.getItem('homeZone')).toBeNull();
    expect(context.context().zone).toBe('sin-casa');
    expect(TestBed.inject(LocationService).lastPosition()).not.toBeNull();
  });
});
