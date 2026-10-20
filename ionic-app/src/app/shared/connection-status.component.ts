import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { ConnectivityService } from '../core/connectivity.service';
import { SyncService } from '../core/sync.service';

/**
 * Indicador online/offline que va en la barra superior de cada página.
 * Muestra un punto de color + texto y, si hay cambios sin enviar, cuántos son.
 * Al tocarlo lleva a Perfil, donde está el detalle de la sincronización.
 */
@Component({
  selector: 'app-connection-status',
  imports: [IonicModule, RouterLink],
  template: `
    <button
      type="button"
      [class]="'status ' + state().css"
      routerLink="/tabs/perfil"
      [attr.aria-label]="'Estado de conexión: ' + state().text"
    >
      <span class="dot"></span>
      <span class="text">{{ state().text }}</span>
      @if (sync.queue().length > 0) {
        <span class="count">{{ sync.queue().length }}</span>
      }
    </button>
  `,
  styles: `
    .status {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-right: 8px;
      padding: 4px 10px;
      font-family: inherit;
      font-size: 0.75rem;
      font-weight: 600;
      line-height: 1.2;
      color: #fff;
      white-space: nowrap;
      background: rgba(0, 0, 0, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.35);
      border-radius: 999px;
      cursor: pointer;
    }
    .dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: currentColor;
    }
    .online .dot {
      background: #4ade80;
      box-shadow: 0 0 0 3px rgba(74, 222, 128, 0.35);
    }
    .offline .dot {
      background: #fbbf24;
      box-shadow: 0 0 0 3px rgba(251, 191, 36, 0.35);
    }
    .syncing .dot {
      background: #93c5fd;
      animation: pulse 1s ease-in-out infinite;
    }
    .count {
      min-width: 18px;
      padding: 1px 5px;
      font-size: 0.7rem;
      text-align: center;
      color: #5c4400;
      background: #fde68a;
      border-radius: 999px;
    }
    @keyframes pulse {
      50% {
        opacity: 0.3;
      }
    }
  `,
})
export class ConnectionStatusComponent {
  readonly connectivity = inject(ConnectivityService);
  readonly sync = inject(SyncService);

  readonly state = computed(() => {
    if (!this.connectivity.isOnline()) return { css: 'offline', text: 'Sin conexión' };
    if (this.sync.isSyncing()) return { css: 'syncing', text: 'Sincronizando' };
    return { css: 'online', text: 'En línea' };
  });
}
