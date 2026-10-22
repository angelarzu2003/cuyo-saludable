import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { ApiError } from './api-error';
import { ApiService } from './api.service';
import { ConnectivityService } from './connectivity.service';
import { NotifyService } from './notify.service';
import { SessionService } from './session.service';
import { SyncService } from './sync.service';
import { Cuyo } from '../interfaces';

describe('SyncService (sincronización local <-> remota)', () => {
  let sync: SyncService;
  const api = { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(), setCache: vi.fn() };
  const notify = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
  const connectivity = { isOnline: signal(true), changes$: new Subject<boolean>() };
  const request = { cuyo_id: 1, items: [{ food_id: 1, quantity: 2 }] };
  const form = { name: 'Coco', sex: 'macho' as const, age_months: 6, weight_g: 800 };
  const pelusa: Cuyo = { id: 1, name: 'Pelusa', sex: 'hembra', age_months: 12, weight_g: 900, photo: null, last_score: 80, last_level: 'buena' };

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    connectivity.isOnline.set(true);
    api.get.mockImplementation((path: string) =>
      Promise.resolve(path === '/evaluations' ? { evaluations: [] } : path === '/foods' ? { foods: [] } : { cuyos: [pelusa] }),
    );

    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: NotifyService, useValue: notify },
        { provide: ConnectivityService, useValue: connectivity },
        { provide: SessionService, useValue: { token: 'token-de-prueba' } },
      ],
    });
    sync = TestBed.inject(SyncService);
  });

  describe('escrituras', () => {
    it('en línea envía directo al servidor con un client_id y no usa la cola', async () => {
      api.post.mockResolvedValue({ evaluation: { id: 9 } });

      const result = await sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' });

      expect(result).toEqual({ evaluation: { id: 9 } });
      expect(api.post).toHaveBeenCalledWith('/evaluations', expect.objectContaining({ ...request, client_id: expect.any(String) }));
      expect(sync.queue().length).toBe(0);
    });

    it('sin conexión guarda el cambio en la cola y en el dispositivo (persistencia local)', async () => {
      connectivity.isOnline.set(false);

      const result = await sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' });

      expect(result).toBeNull();
      expect(api.post).not.toHaveBeenCalled();
      expect(sync.pendingEvaluations()[0].label).toBe('Pelusa');
      expect(JSON.parse(localStorage.getItem('syncQueue')!).length).toBe(1);
    });

    it('si la conexión se cae durante la petición, la encola con el MISMO client_id', async () => {
      api.post.mockRejectedValue(new ApiError('Sin conexión', 'network'));
      connectivity.isOnline.set(true);

      await sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' });

      const sentId = api.post.mock.calls[0][1].client_id;
      expect(sync.queue()[0].local_id).toBe(sentId);
    });

    it('errores de validación no se encolan: se informan al usuario', async () => {
      api.post.mockRejectedValue(new ApiError('Selecciona al menos un alimento', 'validation'));

      await expect(sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' })).rejects.toBeInstanceOf(ApiError);
      expect(sync.queue().length).toBe(0);
    });
  });

  describe('vista local y compactación de la cola', () => {
    beforeEach(() => connectivity.isOnline.set(false));

    it('un cuyo creado offline aparece en la lista con id temporal negativo', async () => {
      await sync.run({ type: 'cuyo:create', temp_id: -5, data: form, label: 'Coco' });

      const list = sync.applyToCuyos([pelusa]);

      expect(list.map((c) => c.name)).toEqual(['Coco', 'Pelusa']);
      expect(list[0]).toMatchObject({ id: -5, pending_sync: true });
    });

    it('editar un cuyo creado offline modifica la creación pendiente (no agrega otra operación)', async () => {
      await sync.run({ type: 'cuyo:create', temp_id: -5, data: form, label: 'Coco' });
      await sync.run({ type: 'cuyo:update', cuyo_id: -5, data: { ...form, name: 'Coquito' }, label: 'Coquito' });

      expect(sync.queue().length).toBe(1);
      expect(sync.queue()[0]).toMatchObject({ type: 'cuyo:create', data: { name: 'Coquito' } });
    });

    it('eliminar un cuyo creado offline borra todos sus cambios: no hay nada que enviar', async () => {
      await sync.run({ type: 'cuyo:create', temp_id: -5, data: form, label: 'Coco' });
      await sync.run({ type: 'evaluation:create', data: { ...request, cuyo_id: -5 }, label: 'Coco' });
      await sync.run({ type: 'cuyo:delete', cuyo_id: -5, label: 'Coco' });

      expect(sync.queue().length).toBe(0);
    });

    it('dos ediciones del mismo cuyo: solo se guarda la última', async () => {
      await sync.run({ type: 'cuyo:update', cuyo_id: 1, data: { ...form, weight_g: 850 }, label: 'Pelusa' });
      await sync.run({ type: 'cuyo:update', cuyo_id: 1, data: { ...form, weight_g: 900 }, label: 'Pelusa' });

      expect(sync.queue().length).toBe(1);
      expect(sync.applyToCuyos([pelusa])[0]).toMatchObject({ weight_g: 900, pending_sync: true });
    });

    it('al unir ediciones conserva la foto nueva aunque la última edición no la cambie', async () => {
      const photo = 'data:image/jpeg;base64,AAA';
      await sync.run({ type: 'cuyo:update', cuyo_id: 1, data: { ...form, photo }, label: 'Pelusa' });
      await sync.run({ type: 'cuyo:update', cuyo_id: 1, data: { ...form, weight_g: 990 }, label: 'Pelusa' });

      expect(sync.queue()[0]).toMatchObject({ data: { photo, weight_g: 990 } });
      expect(sync.applyToCuyos([{ ...pelusa, photo: null }])[0].photo).toBe(photo);
    });

    it('oculta las evaluaciones con eliminación pendiente', async () => {
      await sync.run({ type: 'evaluation:delete', evaluation_id: 7, label: 'Pelusa' });
      const evaluations = [7, 8].map((id) => ({ id, cuyo_id: 1, cuyo_name: 'Pelusa', score: 80, level: 'buena' as const, created_at: '' }));

      expect(sync.applyToEvaluations(evaluations).map((e) => e.id)).toEqual([8]);
    });
  });

  describe('sincronización al recuperar la conexión', () => {
    it('sube la cola en orden y cambia el id temporal por el real en las operaciones siguientes', async () => {
      connectivity.isOnline.set(false);
      await sync.run({ type: 'cuyo:create', temp_id: -5, data: form, label: 'Coco' });
      await sync.run({ type: 'evaluation:create', data: { ...request, cuyo_id: -5 }, label: 'Coco' });

      api.post.mockResolvedValueOnce({ cuyo: { ...form, id: 42 } }).mockResolvedValueOnce({ evaluation: { id: 9 } });
      connectivity.isOnline.set(true);
      await sync.sync();

      expect(api.post).toHaveBeenNthCalledWith(1, '/cuyos', expect.objectContaining({ name: 'Coco' }));
      expect(api.post).toHaveBeenNthCalledWith(2, '/evaluations', expect.objectContaining({ cuyo_id: 42 }));
      expect(sync.queue().length).toBe(0);
      expect(sync.resolveId(-5)).toBe(42);
      expect(notify.success).toHaveBeenCalled();
    });

    it('después de subir, descarga la información del servidor a la caché local', async () => {
      await sync.sync({ refresh: true });

      expect(api.get).toHaveBeenCalledWith('/cuyos');
      expect(api.setCache).toHaveBeenCalledWith('/cuyos', { cuyos: [pelusa] });
      expect(api.setCache).toHaveBeenCalledWith('/cuyos/1', { success: true, cuyo: pelusa });
      expect(sync.lastSyncAt()).not.toBeNull();
    });

    it('si sigue sin conexión a mitad de la subida, conserva lo que falta para reintentar', async () => {
      connectivity.isOnline.set(false);
      await sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' });
      connectivity.isOnline.set(true);
      api.post.mockRejectedValue(new ApiError('Sin conexión', 'network'));

      await sync.sync();

      expect(sync.queue().length).toBe(1);
    });

    it('si el servidor rechaza un cambio (ej. cuyo eliminado), lo descarta y avisa', async () => {
      connectivity.isOnline.set(false);
      await sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' });
      connectivity.isOnline.set(true);
      api.post.mockRejectedValue(new ApiError('El cuyo no existe', 'not_found'));

      await sync.sync();

      expect(sync.queue().length).toBe(0);
      expect(notify.error).toHaveBeenCalled();
    });

    it('eliminar algo que ya no existe en el servidor cuenta como sincronizado', async () => {
      connectivity.isOnline.set(false);
      await sync.run({ type: 'cuyo:delete', cuyo_id: 1, label: 'Pelusa' });
      connectivity.isOnline.set(true);
      api.delete.mockRejectedValue(new ApiError('El cuyo no existe', 'not_found'));

      await sync.sync();

      expect(sync.queue().length).toBe(0);
      expect(notify.error).not.toHaveBeenCalled();
    });

    it('al recuperar la conexión sincroniza solo, sin que el usuario haga nada', async () => {
      connectivity.isOnline.set(false);
      await sync.run({ type: 'evaluation:create', data: request, label: 'Pelusa' });
      api.post.mockResolvedValue({ evaluation: { id: 9 } });

      connectivity.isOnline.set(true);
      connectivity.changes$.next(true);
      await vi.waitFor(() => expect(sync.queue().length).toBe(0));
      // y al terminar muestra el aviso verde "Conexión restablecida"
      await vi.waitFor(() => expect(sync.justReconnected()).toBe(true));
    });
  });

  it('migra las evaluaciones pendientes de la cola de la versión 1.2', () => {
    localStorage.setItem(
      'pendingEvaluations',
      JSON.stringify([{ ...request, local_id: 1, cuyo_name: 'Pelusa', created_at: '2026-10-01T10:00:00Z' }]),
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: NotifyService, useValue: notify },
        { provide: ConnectivityService, useValue: connectivity },
        { provide: SessionService, useValue: { token: 'token-de-prueba' } },
      ],
    });

    const migrated = TestBed.inject(SyncService);

    expect(migrated.pendingEvaluations()).toEqual([expect.objectContaining({ label: 'Pelusa', data: request })]);
    expect(localStorage.getItem('pendingEvaluations')).toBeNull();
  });
});
