import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AlertController, IonicModule } from '@ionic/angular/lazy';
import { ApiService } from '../../core/api.service';
import { ConnectivityService } from '../../core/connectivity.service';
import { NotifyService } from '../../core/notify.service';
import { SessionService } from '../../core/session.service';
import { SyncService } from '../../core/sync.service';
import { AuthService } from '../../services/auth.service';
import { ContextService } from '../../services/context.service';
import { ConnectionStatusComponent } from '../../shared/connection-status.component';
import { OfflineBannerComponent } from '../../shared/offline-banner.component';
import { OPERATION_LABELS } from '../../shared/operation-labels';

/** Datos del usuario, estado de conexión/sincronización, servidor y cierre de sesión. */
@Component({
  selector: 'app-profile',
  imports: [IonicModule, RouterLink, FormsModule, DatePipe, OfflineBannerComponent, ConnectionStatusComponent],
  templateUrl: './profile.page.html',
})
export class ProfilePage {
  private authService = inject(AuthService);
  private api = inject(ApiService);
  private notify = inject(NotifyService);
  private alertController = inject(AlertController);
  private router = inject(Router);

  readonly user = inject(SessionService).user;
  readonly connectivity = inject(ConnectivityService);
  private context = inject(ContextService);
  readonly activeRules = computed(() => this.context.activeRules().map((rule) => rule.id).join(', '));
  readonly sync = inject(SyncService);
  readonly labels = OPERATION_LABELS;
  readonly appVersion = '3.0.0';

  serverUrl = this.api.baseUrl();
  isTesting = signal(false);

  /** Sube los cambios pendientes y descarga los datos del servidor. Si no hay conexión, la verifica primero. */
  async syncNow() {
    if (!this.connectivity.isOnline() && !(await this.connectivity.check())) {
      await this.notify.info('📴 Sigues sin conexión. Se sincronizará solo cuando vuelva');
      return;
    }
    const hadPending = this.sync.queue().length > 0;
    await this.sync.sync({ refresh: true });
    // Si había pendientes, SyncService ya avisó cuántos se enviaron
    if (!hadPending) {
      await this.notify.success('☁️ Información actualizada desde el servidor');
    }
  }

  async saveServerUrl() {
    this.api.setBaseUrl(this.serverUrl);
    this.serverUrl = this.api.baseUrl();
    await this.notify.success('Servidor guardado');
  }

  /** Prueba la URL escrita (GET /health) antes de guardarla. */
  async testServerUrl() {
    this.isTesting.set(true);
    try {
      const health = await this.api.checkHealth(this.serverUrl);
      await this.notify.success(`✅ ${health.service} v${health.version} · base de datos ${health.database}`);
    } catch {
      await this.notify.error(null, 'La API no responde en esa URL. Revisa la IP y que XAMPP esté encendido.');
    } finally {
      this.isTesting.set(false);
    }
  }

  async confirmLogout() {
    const pending = this.sync.queue().length;
    const alert = await this.alertController.create({
      header: '¿Cerrar sesión?',
      message: pending > 0 ? `Tienes ${pending} cambio(s) sin sincronizar que se perderán.` : undefined,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Cerrar sesión', role: 'destructive', handler: () => this.logout() },
      ],
    });
    await alert.present();
  }

  private async logout() {
    await this.authService.logout();
    this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
