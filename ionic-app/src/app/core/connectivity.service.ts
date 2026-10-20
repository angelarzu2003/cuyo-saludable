import { Injectable, Injector, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { OfflineReason } from '../interfaces';
import { ApiService } from './api.service';

/** Cada cuánto se pregunta al servidor si ya volvió, mientras no hay conexión. */
const HEARTBEAT_MS = 10_000;

/**
 * Estado de la conexión con el servidor (online / offline).
 *
 * Detecta la PÉRDIDA de conexión por dos vías:
 * - El navegador avisa que el dispositivo se quedó sin internet (evento "offline").
 * - Una petición a la API no obtiene respuesta (lo marca api-error.interceptor.ts).
 *
 * Detecta la RECUPERACIÓN con un "latido": mientras está offline consulta GET /health
 * cada 10 s (y de inmediato cuando el navegador dispara el evento "online").
 * Al volver, emite `changes$` con true y SyncService envía los cambios pendientes.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  // ApiService se pide al usarlo (no en el constructor) para evitar una dependencia circular
  private injector = inject(Injector);

  readonly isOnline = signal(navigator.onLine);
  readonly reason = signal<OfflineReason | null>(navigator.onLine ? null : 'sin-internet');
  /** Fecha del último cambio de estado (para mostrar "sin conexión desde..."). */
  readonly changedAt = signal(new Date().toISOString());

  /** Emite true al recuperar la conexión y false al perderla. */
  readonly changes$ = new Subject<boolean>();

  private isChecking = false;

  constructor() {
    window.addEventListener('offline', () => this.markOffline('sin-internet'));
    window.addEventListener('online', () => this.check());
    setInterval(() => {
      if (!this.isOnline()) {
        this.check();
      }
    }, HEARTBEAT_MS);
  }

  markOnline(): void {
    this.update(true, null);
  }

  /** Sin indicar el motivo, se deduce: si el navegador tiene internet, el que falla es el servidor. */
  markOffline(reason: OfflineReason = navigator.onLine ? 'servidor' : 'sin-internet'): void {
    this.update(false, reason);
  }

  /**
   * Pregunta al servidor si responde (GET /health, sin barra de carga).
   * El interceptor de errores actualiza el estado según el resultado.
   */
  async check(): Promise<boolean> {
    if (this.isChecking) {
      return this.isOnline();
    }
    this.isChecking = true;
    try {
      await this.injector.get(ApiService).checkHealth(undefined, { silent: true });
    } catch {
      // El resultado ya lo registró el interceptor (markOnline / markOffline)
    } finally {
      this.isChecking = false;
    }
    return this.isOnline();
  }

  private update(online: boolean, reason: OfflineReason | null): void {
    this.reason.set(reason);
    if (this.isOnline() === online) {
      return;
    }
    this.isOnline.set(online);
    this.changedAt.set(new Date().toISOString());
    this.changes$.next(online);
  }
}
