import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { LocationError, LocationService, toLocationError } from './location.service';

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: { checkPermissions: vi.fn(), requestPermissions: vi.fn(), getCurrentPosition: vi.fn() },
}));

const position = { timestamp: 1700000000000, coords: { latitude: -12.046374, longitude: -77.042793, accuracy: 12, altitude: 154 } };

describe('LocationService (geolocalización)', () => {
  let location: LocationService;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    location = TestBed.inject(LocationService);
  });

  it('si el permiso no se ha pedido, lo solicita antes de leer la ubicación', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' });
    vi.mocked(Geolocation.requestPermissions).mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    vi.mocked(Geolocation.getCurrentPosition).mockResolvedValue(position as never);

    const point = await location.getCurrentPosition();

    expect(Geolocation.requestPermissions).toHaveBeenCalledWith({ permissions: ['location'] });
    expect(point).toMatchObject({ latitude: -12.046374, longitude: -77.042793, accuracy: 12, altitude: 154 });
    expect(location.permission()).toBe('granted');
  });

  it('guarda la última ubicación en el dispositivo', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    vi.mocked(Geolocation.getCurrentPosition).mockResolvedValue(position as never);

    await location.getCurrentPosition();

    expect(JSON.parse(localStorage.getItem('lastLocation')!).latitude).toBe(-12.046374);
    expect(Geolocation.requestPermissions).not.toHaveBeenCalled();
  });

  it('si el usuario rechaza el permiso, lanza un error "denied" y no intenta leer la ubicación', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' });
    vi.mocked(Geolocation.requestPermissions).mockResolvedValue({ location: 'denied', coarseLocation: 'denied' });

    const error = (await location.getCurrentPosition().catch((e: unknown) => e)) as LocationError;

    expect(error.kind).toBe('denied');
    expect(location.permission()).toBe('denied');
    expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('tras un rechazo anterior vuelve a pedir el permiso (Android decide si muestra el diálogo)', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'denied', coarseLocation: 'denied' });
    vi.mocked(Geolocation.requestPermissions).mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    vi.mocked(Geolocation.getCurrentPosition).mockResolvedValue(position as never);

    await location.getCurrentPosition();

    expect(Geolocation.requestPermissions).toHaveBeenCalled();
    expect(location.permission()).toBe('granted');
  });

  it('si Android responde "prompt-with-rationale" tras el diálogo, es un rechazo: no se pide otra vez', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' });
    vi.mocked(Geolocation.requestPermissions).mockResolvedValue({ location: 'prompt-with-rationale', coarseLocation: 'prompt-with-rationale' });

    await expect(location.getCurrentPosition()).rejects.toMatchObject({ kind: 'denied' });
    expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled(); // evita el segundo diálogo
    expect(Geolocation.requestPermissions).toHaveBeenCalledTimes(1);
  });

  it('con la ubicación del teléfono apagada, el error es "disabled"', async () => {
    vi.mocked(Geolocation.checkPermissions).mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    vi.mocked(Geolocation.getCurrentPosition).mockRejectedValue({ code: 'OS-PLUG-GLOC-0007', message: 'Location services are not enabled.' });

    await expect(location.getCurrentPosition()).rejects.toMatchObject({ kind: 'disabled' });
  });
});

describe('toLocationError (Android y navegador)', () => {
  it.each([
    [{ code: 'OS-PLUG-GLOC-0003', message: 'Location permission request was denied.' }, 'denied'],
    [{ code: 'OS-PLUG-GLOC-0009', message: 'Request to enable location was denied.' }, 'disabled'],
    [{ code: 'OS-PLUG-GLOC-0010', message: 'Could not obtain location in time.' }, 'timeout'],
    [{ code: 'OS-PLUG-GLOC-0017', message: 'Network and Location turned off.' }, 'disabled'],
    [{ code: 1, message: 'User denied Geolocation' }, 'denied'], // navegador
    [{ code: 3, message: 'Timeout expired' }, 'timeout'], // navegador
    [{ code: 2, message: 'Position unavailable' }, 'unavailable'], // navegador
    [new Error('algo inesperado'), 'unavailable'],
  ])('%o -> %s', (error, kind) => {
    const result = toLocationError(error);

    expect(result.kind).toBe(kind);
    expect(result.message.length).toBeGreaterThan(10); // siempre hay un mensaje para el usuario
  });
});
