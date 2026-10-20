import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { ConnectivityService } from '../core/connectivity.service';
import { SyncService } from '../core/sync.service';

/**
 * Franja de estado de la conexión. Va dentro del <ion-header>, debajo de la barra.
 * - Naranja: sin conexión (sin internet o servidor apagado), con la fecha de los datos guardados.
 * - Azul: sincronizando los cambios pendientes.
 * - Verde (4 s): se recuperó la conexión y ya se sincronizó todo.
 */
@Component({
  selector: 'app-offline-banner',
  imports: [IonicModule, DatePipe],
  template: `
    @switch (state()) {
      @case ('offline') {
        <div class="banner offline" role="status">
          <ion-icon name="cloud-offline-outline"></ion-icon>
          <span>
            <strong>{{ connectivity.reason() === 'servidor' ? 'Servidor no disponible' : 'Sin internet' }}</strong>
            · datos guardados
            @if (sync.lastSyncAt(); as lastSync) {
              del {{ lastSync | date: 'dd/MM HH:mm' }}
            }
            @if (sync.queue().length > 0) {
              · {{ sync.queue().length }} cambio(s) por sincronizar
            }
          </span>
        </div>
      }
      @case ('syncing') {
        <div class="banner syncing" role="status">
          <ion-spinner name="dots"></ion-spinner>
          <span><strong>Sincronizando</strong> · {{ sync.queue().length }} cambio(s) pendientes</span>
        </div>
      }
      @case ('reconnected') {
        <div class="banner online" role="status">
          <ion-icon name="cloud-done-outline"></ion-icon>
          <span><strong>Conexión restablecida</strong> · información actualizada</span>
        </div>
      }
    }
  `,
  styles: `
    .banner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 6px 12px;
      font-size: 0.85rem;
      text-align: center;
    }
    .banner ion-icon {
      flex-shrink: 0;
      font-size: 1.1rem;
    }
    .banner ion-spinner {
      width: 20px;
      height: 20px;
    }
    .offline {
      color: #5c4400;
      background: var(--ion-color-warning-tint);
    }
    .syncing {
      color: #0b3b77;
      background: #dbeafe;
    }
    .online {
      color: #14532d;
      background: #dcfce7;
    }
  `,
})
export class OfflineBannerComponent {
  readonly connectivity = inject(ConnectivityService);
  readonly sync = inject(SyncService);

  readonly state = computed(() => {
    if (!this.connectivity.isOnline()) return 'offline';
    if (this.sync.isSyncing() && this.sync.queue().length > 0) return 'syncing';
    if (this.sync.justReconnected()) return 'reconnected';
    return null;
  });
}
