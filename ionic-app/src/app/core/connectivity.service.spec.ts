import { TestBed } from '@angular/core/testing';
import { ApiService } from './api.service';
import { ConnectivityService } from './connectivity.service';

describe('ConnectivityService (pérdida y recuperación de conexión)', () => {
  let connectivity: ConnectivityService;
  const api = { checkHealth: vi.fn() };
  let changes: boolean[];

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    connectivity = TestBed.inject(ConnectivityService);
    connectivity.markOnline();
    changes = [];
    connectivity.changes$.subscribe((online) => changes.push(online));
  });

  it('el evento "offline" del navegador marca sin conexión por falta de internet', () => {
    window.dispatchEvent(new Event('offline'));

    expect(connectivity.isOnline()).toBe(false);
    expect(connectivity.reason()).toBe('sin-internet');
    expect(changes).toEqual([false]);
  });

  it('si el navegador tiene internet pero la API no responde, el motivo es el servidor', () => {
    connectivity.markOffline();

    expect(connectivity.reason()).toBe('servidor');
  });

  it('solo emite cuando el estado cambia (no repite avisos)', () => {
    connectivity.markOffline();
    connectivity.markOffline();
    connectivity.markOnline();
    connectivity.markOnline();

    expect(changes).toEqual([false, true]);
  });

  it('check() consulta /health sin barra de carga para saber si el servidor volvió', async () => {
    connectivity.markOffline();
    api.checkHealth.mockImplementation(async () => connectivity.markOnline()); // lo haría el interceptor

    await expect(connectivity.check()).resolves.toBe(true);
    expect(api.checkHealth).toHaveBeenCalledWith(undefined, { silent: true });
  });
});
