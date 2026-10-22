import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { ENDPOINTS } from './api-endpoints';
import { ApiError, isNetworkError } from './api-error';
import { ApiService } from './api.service';
import { ConnectivityService } from './connectivity.service';
import { NotifyService } from './notify.service';
import { SessionService } from './session.service';
import { StorageService } from './storage.service';
import { OPERATION_LABELS } from '../shared/operation-labels';
import {
  Cuyo,
  CuyoListResponse,
  CuyoResponse,
  EvaluationListResponse,
  EvaluationRequest,
  EvaluationSummary,
  FoodListResponse,
  NewOperation,
  PendingOperation,
} from '../interfaces';

const QUEUE_KEY = 'syncQueue';
const LEGACY_QUEUE_KEY = 'pendingEvaluations'; // cola de la v1.2 (solo evaluaciones)
const ID_MAP_KEY = 'syncIdMap';
const LAST_SYNC_KEY = 'lastSyncAt';
const RETRY_INTERVAL_MS = 30_000;
/** Cuánto tiempo se muestra el aviso verde "Conexión restablecida". */
const RECONNECTED_NOTICE_MS = 4000;

type CuyoCreateOperation = Extract<PendingOperation, { type: 'cuyo:create' }>;

/**
 * Sincronización entre la información LOCAL (dispositivo) y la REMOTA (API + MySQL).
 *
 * - Escrituras: run() intenta enviarlas al servidor; sin conexión las guarda en una cola
 *   persistente (patrón "outbox") y la app las muestra como si ya estuvieran hechas.
 * - Subida: al recuperar la conexión (o cada 30 s, o con "Sincronizar ahora") se envía
 *   la cola EN ORDEN. Cada creación lleva un client_id para que un reintento no la duplique.
 * - Descarga: después se trae del servidor la información actualizada y se guarda en la caché.
 *
 * Ver el diagrama del proceso completo en SINCRONIZACION.md.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private api = inject(ApiService);
  private storage = inject(StorageService);
  private session = inject(SessionService);
  private notify = inject(NotifyService);
  private connectivity = inject(ConnectivityService);

  /** Cambios pendientes de enviar, en el orden en que se hicieron. */
  readonly queue = signal<PendingOperation[]>(this.loadQueue());
  readonly pendingEvaluations = computed(() =>
    this.queue().filter((op): op is Extract<PendingOperation, { type: 'evaluation:create' }> => op.type === 'evaluation:create'),
  );
  readonly isSyncing = signal(false);
  /** Fecha de la última descarga completa desde el servidor. */
  readonly lastSyncAt = signal<string | null>(this.storage.get<string>(LAST_SYNC_KEY));
  /** true durante unos segundos al terminar la sincronización que sigue a una reconexión. */
  readonly justReconnected = signal(false);

  /** Emite cada vez que cambian los datos por una sincronización, para que las páginas recarguen. */
  readonly synced$ = new Subject<void>();

  /** id temporal (negativo) -> id real, de los cuyos creados offline que ya se sincronizaron. */
  private idMap = this.storage.get<Record<string, number>>(ID_MAP_KEY) ?? {};
  private reconnectedTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.connectivity.changes$.subscribe((online) => this.onConnectivityChange(online));
    setInterval(() => this.sync(), RETRY_INTERVAL_MS);
  }

  /**
   * Ejecuta una escritura con soporte offline.
   * En línea (y sin cambios anteriores en cola) la envía al servidor y devuelve su respuesta.
   * Sin conexión, o si la petición se queda sin respuesta, la guarda en la cola y devuelve null.
   */
  async run<T>(operation: NewOperation): Promise<T | null> {
    const op = this.resolveIds({
      ...operation,
      local_id: newLocalId(),
      created_at: new Date().toISOString(),
    } as PendingOperation);

    // Si ya hay cambios en cola, este también se encola: así se respeta el orden
    if (this.connectivity.isOnline() && this.queue().length === 0) {
      try {
        return await this.send<T>(op);
      } catch (error) {
        if (!isNetworkError(error)) {
          throw error;
        }
        // Se cayó la conexión durante la petición: se encola con el mismo client_id
      }
    }

    this.enqueue(op);
    if (this.connectivity.isOnline()) {
      void this.sync();
    }
    return null;
  }

  /** Quita un cambio de la cola sin enviarlo. */
  discard(localId: string): void {
    const op = this.queue().find((item) => item.local_id === localId);
    if (!op) {
      return;
    }
    // Si se descarta la creación de un cuyo, también los cambios que dependen de él
    this.save(
      op.type === 'cuyo:create'
        ? this.queue().filter((item) => cuyoIdOf(item) !== op.temp_id)
        : this.queue().filter((item) => item.local_id !== localId),
    );
  }

  /** Borra todo lo local de la sincronización (al cerrar sesión). */
  clear(): void {
    this.save([]);
    this.idMap = {};
    this.storage.remove(ID_MAP_KEY);
    this.lastSyncAt.set(null);
    this.storage.remove(LAST_SYNC_KEY);
  }

  /** Traduce el id temporal de un cuyo creado offline a su id real, si ya se sincronizó. */
  resolveId(id: number): number {
    return this.idMap[id] ?? id;
  }

  /**
   * Sincroniza en dos pasos:
   * 1. SUBIDA: envía la cola de cambios pendientes, en orden.
   * 2. DESCARGA: trae del servidor la información actualizada y la guarda en el dispositivo.
   * La descarga se hace si se subió algo o si se pide con refresh (al reconectar, al iniciar sesión...).
   */
  async sync({ refresh = false } = {}): Promise<void> {
    if (this.isSyncing() || !this.session.token || !this.connectivity.isOnline()) {
      return;
    }
    if (this.queue().length === 0 && !refresh) {
      return;
    }

    this.isSyncing.set(true);
    try {
      const sent = await this.push();
      const downloaded = sent > 0 || refresh ? await this.pull() : false;

      if (sent > 0) {
        void this.notify.success(`☁️ Se sincronizaron ${sent} cambio(s) pendientes`);
      }
      if (sent > 0 || downloaded) {
        this.synced$.next();
      }
    } finally {
      this.isSyncing.set(false);
    }
  }

  // ---------------------------------------------------------------------------
  // Vista local: datos del servidor (caché) + cambios pendientes aplicados encima
  // ---------------------------------------------------------------------------

  applyToCuyos(cuyos: Cuyo[]): Cuyo[] {
    let result = [...cuyos];
    for (const op of this.queue()) {
      if (op.type === 'cuyo:create') {
        result.push({ id: op.temp_id, ...op.data, photo: op.data.photo ?? null, last_score: null, last_level: null, pending_sync: true });
      } else if (op.type === 'cuyo:update') {
        result = result.map((cuyo) => (cuyo.id === op.cuyo_id ? { ...cuyo, ...op.data, pending_sync: true } : cuyo));
      } else if (op.type === 'cuyo:delete') {
        result = result.filter((cuyo) => cuyo.id !== op.cuyo_id);
      }
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Oculta las evaluaciones con eliminación pendiente y las de cuyos que se van a eliminar. */
  applyToEvaluations(evaluations: EvaluationSummary[]): EvaluationSummary[] {
    const deleted = new Set<number>();
    const deletedCuyos = new Set<number>();
    for (const op of this.queue()) {
      if (op.type === 'evaluation:delete') deleted.add(op.evaluation_id);
      if (op.type === 'cuyo:delete') deletedCuyos.add(op.cuyo_id);
    }
    return evaluations.filter((item) => !deleted.has(item.id) && !deletedCuyos.has(item.cuyo_id));
  }

  // ---------------------------------------------------------------------------
  // Internos
  // ---------------------------------------------------------------------------

  /** Pérdida y recuperación de la conexión: avisa y, al volver, sincroniza. */
  private async onConnectivityChange(online: boolean): Promise<void> {
    if (!this.session.token) {
      return;
    }
    if (!online) {
      void this.notify.info('📴 Sin conexión. Tus cambios se guardarán en el dispositivo');
      return;
    }
    if (this.queue().length === 0) {
      void this.notify.success('🔌 Conexión restablecida');
    }
    await this.sync({ refresh: true });

    this.justReconnected.set(true);
    clearTimeout(this.reconnectedTimer);
    this.reconnectedTimer = setTimeout(() => this.justReconnected.set(false), RECONNECTED_NOTICE_MS);
  }

  /** Guarda en la cola, compactando cambios que se anulan o reemplazan entre sí. */
  private enqueue(op: PendingOperation): void {
    let queue = this.queue();

    if (op.type === 'cuyo:update') {
      const create = this.findCreate(op.cuyo_id);
      if (create) {
        // Cuyo creado offline y editado antes de sincronizar: basta con crear la versión final
        const data = { ...create.data, ...op.data };
        this.save(queue.map((item) => (item === create ? { ...create, data, label: op.label } : item)));
        return;
      }
      // Dos ediciones del mismo cuyo: se unen en una (la foto de la primera se conserva si la segunda no la cambia)
      const cuyoId = op.cuyo_id;
      const previous = queue.find((item) => item.type === 'cuyo:update' && item.cuyo_id === cuyoId);
      if (previous?.type === 'cuyo:update') {
        op = { ...op, data: { ...previous.data, ...op.data } };
      }
      queue = queue.filter((item) => item !== previous);
    }

    if (op.type === 'cuyo:delete') {
      const neverSynced = this.findCreate(op.cuyo_id) !== undefined;
      // Ya no tiene sentido enviar cambios de un cuyo que se va a eliminar
      queue = queue.filter((item) => cuyoIdOf(item) !== op.cuyo_id);
      if (neverSynced) {
        this.save(queue); // nunca llegó al servidor: no hay nada que eliminar allá
        return;
      }
    }

    this.save([...queue, op]);
  }

  /** Envía la cola al servidor, en orden. Devuelve cuántos cambios se aplicaron. */
  private async push(): Promise<number> {
    let sent = 0;

    while (this.queue().length > 0) {
      const op = this.queue()[0];
      try {
        const response = await this.send<Partial<CuyoResponse>>(op);
        if (op.type === 'cuyo:create' && response.cuyo) {
          this.remap(op.temp_id, response.cuyo.id);
        }
        this.remove(op.local_id);
        sent++;
      } catch (error) {
        // Sin conexión o sesión expirada: se detiene y se reintentará después
        if (isNetworkError(error) || (error instanceof ApiError && error.kind === 'unauthorized')) {
          break;
        }
        // Eliminar algo que ya no existe en el servidor: el resultado es el mismo, cuenta como hecho
        if (error instanceof ApiError && error.kind === 'not_found' && op.type.endsWith(':delete')) {
          this.remove(op.local_id);
          sent++;
          continue;
        }
        // El servidor rechazó el cambio (ej. datos inválidos o el cuyo ya no existe): se descarta y se avisa
        const reason = error instanceof ApiError ? error.message : 'error del servidor';
        void this.notify.error(null, `No se pudo sincronizar "${OPERATION_LABELS[op.type].text}: ${op.label}". ${reason}`);
        this.discard(op.local_id);
      }
    }
    return sent;
  }

  /** Descarga la información del servidor y la guarda en el dispositivo. */
  private async pull(): Promise<boolean> {
    try {
      const [cuyos, evaluations, foods] = await Promise.all([
        this.api.get<CuyoListResponse>(ENDPOINTS.cuyos),
        this.api.get<EvaluationListResponse>(ENDPOINTS.evaluations),
        this.api.get<FoodListResponse>(ENDPOINTS.foods),
      ]);
      this.api.setCache(ENDPOINTS.cuyos, cuyos);
      this.api.setCache(ENDPOINTS.evaluations, evaluations);
      this.api.setCache(ENDPOINTS.foods, foods);

      // También la ficha y el historial de cada cuyo, para poder abrirlos sin conexión
      for (const cuyo of cuyos.cuyos) {
        this.api.setCache(ENDPOINTS.cuyo(cuyo.id), { success: true, cuyo });
        this.api.setCache(ENDPOINTS.cuyoEvaluations(cuyo.id), {
          success: true,
          evaluations: evaluations.evaluations.filter((item) => item.cuyo_id === cuyo.id),
        });
      }

      const now = new Date().toISOString();
      this.lastSyncAt.set(now);
      this.storage.set(LAST_SYNC_KEY, now);
      return true;
    } catch {
      return false; // se perdió la conexión a mitad: se queda la copia anterior
    }
  }

  private send<T>(op: PendingOperation): Promise<T> {
    switch (op.type) {
      case 'cuyo:create':
        return this.api.post<T>(ENDPOINTS.cuyos, { ...op.data, client_id: op.local_id });
      case 'cuyo:update':
        return this.api.put<T>(ENDPOINTS.cuyo(op.cuyo_id), op.data);
      case 'cuyo:delete':
        return this.api.delete<T>(ENDPOINTS.cuyo(op.cuyo_id));
      case 'evaluation:create':
        return this.api.post<T>(ENDPOINTS.evaluations, { ...op.data, client_id: op.local_id });
      case 'evaluation:delete':
        return this.api.delete<T>(ENDPOINTS.evaluation(op.evaluation_id));
    }
  }

  /** El servidor asignó el id real a un cuyo creado offline: se actualizan los cambios que lo usan. */
  private remap(tempId: number, realId: number): void {
    this.idMap = { ...this.idMap, [tempId]: realId };
    this.storage.set(ID_MAP_KEY, this.idMap);
    this.save(this.queue().map((op) => this.resolveIds(op)));
  }

  private resolveIds(op: PendingOperation): PendingOperation {
    if (op.type === 'cuyo:update' || op.type === 'cuyo:delete') {
      return { ...op, cuyo_id: this.resolveId(op.cuyo_id) };
    }
    if (op.type === 'evaluation:create') {
      return { ...op, data: { ...op.data, cuyo_id: this.resolveId(op.data.cuyo_id) } };
    }
    return op;
  }

  private findCreate(tempId: number): CuyoCreateOperation | undefined {
    return this.queue().find((op): op is CuyoCreateOperation => op.type === 'cuyo:create' && op.temp_id === tempId);
  }

  private remove(localId: string): void {
    this.save(this.queue().filter((op) => op.local_id !== localId));
  }

  private save(queue: PendingOperation[]): void {
    this.queue.set(queue);
    this.storage.set(QUEUE_KEY, queue);
  }

  private loadQueue(): PendingOperation[] {
    const queue = this.storage.get<PendingOperation[]>(QUEUE_KEY) ?? [];

    // Migración: evaluaciones que quedaron pendientes en la cola de la versión 1.2
    const legacy = this.storage.get<(EvaluationRequest & { cuyo_name: string; created_at: string })[]>(LEGACY_QUEUE_KEY);
    if (legacy?.length) {
      queue.push(
        ...legacy.map((item): PendingOperation => ({
          type: 'evaluation:create',
          data: { cuyo_id: item.cuyo_id, items: item.items },
          label: item.cuyo_name,
          local_id: newLocalId(),
          created_at: item.created_at,
        })),
      );
      this.storage.set(QUEUE_KEY, queue);
    }
    this.storage.remove(LEGACY_QUEUE_KEY);
    return queue;
  }
}

let lastTempId = 0;

/** Id temporal (negativo) para un cuyo creado offline: nunca choca con los ids del servidor. */
export function newTempId(): number {
  lastTempId = Math.min(-Date.now(), lastTempId - 1);
  return lastTempId;
}

/** UUID para cada operación (randomUUID solo existe en https/localhost; si no, se genera a mano). */
function newLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });
}

/** id del cuyo al que afecta una operación (o null si no afecta a un cuyo). */
function cuyoIdOf(op: PendingOperation): number | null {
  switch (op.type) {
    case 'cuyo:create':
      return op.temp_id;
    case 'cuyo:update':
    case 'cuyo:delete':
      return op.cuyo_id;
    case 'evaluation:create':
      return op.data.cuyo_id;
    default:
      return null;
  }
}
