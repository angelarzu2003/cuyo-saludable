import { TestBed } from '@angular/core/testing';
import { Haptics } from '@capacitor/haptics';
import { AccelListenerEvent, Motion } from '@capacitor/motion';
import { MotionError, MotionService, NO_DATA_TIMEOUT_MS } from './motion.service';

type Listener = (event: unknown) => void;
const listeners: Record<string, Listener> = {};
const remove = vi.fn().mockResolvedValue(undefined);

vi.mock('@capacitor/motion', () => ({
  Motion: {
    addListener: vi.fn(async (name: string, listener: Listener) => {
      listeners[name] = listener;
      return { remove };
    }),
  },
}));
vi.mock('@capacitor/haptics', () => ({ Haptics: { vibrate: vi.fn().mockResolvedValue(undefined) } }));

const reading = (z: number, linear: number | null = null): AccelListenerEvent =>
  ({
    accelerationIncludingGravity: { x: 0, y: 0, z },
    acceleration: linear === null ? { x: null, y: null, z: null } : { x: 0, y: 0, z: linear },
    rotationRate: { alpha: 1, beta: 2, gamma: 3 },
    interval: 16,
  }) as unknown as AccelListenerEvent;

describe('MotionService (acelerómetro, giroscopio y orientación)', () => {
  let motion: MotionService;
  let now = 1_000_000;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 120));
    // Lo que tiene un teléfono: el evento existe y la app corre en un contexto seguro
    vi.stubGlobal('DeviceMotionEvent', class {});
    vi.stubGlobal('isSecureContext', true);
    motion = TestBed.inject(MotionService);
  });

  afterEach(async () => {
    await motion.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('se suscribe a los eventos "accel" y "orientation" del plugin', async () => {
    await motion.start();

    expect(Motion.addListener).toHaveBeenCalledWith('accel', expect.any(Function));
    expect(Motion.addListener).toHaveBeenCalledWith('orientation', expect.any(Function));
    expect(motion.isRunning()).toBe(true);
  });

  it('muestra cada lectura: vectores, frecuencia, intensidad y orientación', async () => {
    await motion.start();
    listeners['accel'](reading(9.81, 0.2));
    listeners['orientation']({ alpha: 350, beta: 5, gamma: -3 });

    expect(motion.sample()?.accelerationIncludingGravity).toEqual({ x: 0, y: 0, z: 9.81 });
    expect(motion.sample()?.rotationRate).toEqual({ alpha: 1, beta: 2, gamma: 3 });
    expect(motion.frequency()).toBe(63);
    expect(motion.intensity()).toBeCloseTo(0.2, 6);
    expect(motion.level()).toBe('calma');
    expect(motion.orientation()).toEqual({ alpha: 350, beta: 5, gamma: -3 });
    expect(motion.history()).toHaveLength(1);
    expect(motion.gravity()).toEqual({ x: 0, y: 0, z: 9.81 });
  });

  it('sin aceleración lineal, calcula la intensidad con la que incluye la gravedad', async () => {
    await motion.start();
    listeners['accel'](reading(9.80665 + 5));

    expect(motion.sample()?.acceleration).toBeNull();
    expect(motion.intensity()).toBeCloseTo(5, 6);
    expect(motion.level()).toBe('sacudida');
  });

  it('vibra con una sacudida fuerte, salvo que se desactive', async () => {
    await motion.start();
    listeners['accel'](reading(9.81, 6));
    expect(Haptics.vibrate).toHaveBeenCalledWith({ duration: 300 });

    motion.vibrateOnJolt.set(false);
    now += 2000;
    listeners['accel'](reading(9.81, 7));
    expect(Haptics.vibrate).toHaveBeenCalledTimes(1);
    expect(motion.liveSummary().jolts).toBe(2);
  });

  it('al terminar deja de escuchar los sensores y guarda el resumen', async () => {
    await motion.start();
    listeners['accel'](reading(9.81, 0.1));
    listeners['accel'](reading(9.81, 5));
    await motion.stop();

    expect(remove).toHaveBeenCalledTimes(2);
    expect(motion.isRunning()).toBe(false);
    expect(motion.summary()).toMatchObject({ samples: 2, jolts: 1 });
  });

  it('si en 3 s no llega ninguna lectura válida, avisa que no hay sensor', async () => {
    const onNoData = vi.fn();
    await motion.start(onNoData);
    listeners['accel']({ accelerationIncludingGravity: null, acceleration: null, rotationRate: null, interval: 16 });

    await vi.advanceTimersByTimeAsync(NO_DATA_TIMEOUT_MS);

    expect(onNoData).toHaveBeenCalledWith(expect.objectContaining({ kind: 'no-data' }));
    expect(motion.isRunning()).toBe(false);
  });

  it('en iPhone pide el permiso y, si se rechaza, no empieza', async () => {
    vi.stubGlobal('DeviceMotionEvent', { requestPermission: vi.fn().mockResolvedValue('denied') });

    const error = (await motion.start().catch((e: unknown) => e)) as MotionError;

    expect(error.kind).toBe('denied');
    expect(Motion.addListener).not.toHaveBeenCalled();
  });

  it('sin el evento devicemotion o fuera de https, explica por qué no puede leer los sensores', async () => {
    vi.stubGlobal('isSecureContext', false);
    expect(((await motion.start().catch((e: unknown) => e)) as MotionError).kind).toBe('insecure');

    delete (window as unknown as Record<string, unknown>)['DeviceMotionEvent'];
    expect(((await motion.start().catch((e: unknown) => e)) as MotionError).kind).toBe('unsupported');
    expect(Motion.addListener).not.toHaveBeenCalled();
  });
});
