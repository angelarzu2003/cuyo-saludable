import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AlertController, IonicModule } from '@ionic/angular/lazy';
import { ApiService } from '../../core/api.service';
import { NotifyService } from '../../core/notify.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [IonicModule, FormsModule],
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
})
export class LoginPage {
  private authService = inject(AuthService);
  private notify = inject(NotifyService);
  private router = inject(Router);
  private alertController = inject(AlertController);
  readonly api = inject(ApiService);

  email = '';
  password = '';
  isLoading = signal(false);

  /**
   * Cambia la URL de la API antes de iniciar sesión (necesario en el APK: en el celular
   * "localhost" es el propio teléfono). Se prueba con GET /health antes de guardarla.
   */
  async configureServer() {
    const alert = await this.alertController.create({
      header: 'Servidor',
      message: 'URL de la API. Ej: http://192.168.1.50/proyecto/api (la IP de la PC con XAMPP)',
      inputs: [{ name: 'url', type: 'url', value: this.api.baseUrl(), placeholder: 'http://...' }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Guardar', handler: (data: { url: string }) => void this.saveServer(data.url) },
      ],
    });
    await alert.present();
  }

  private async saveServer(url: string) {
    try {
      const health = await this.api.checkHealth(url);
      this.api.setBaseUrl(url);
      await this.notify.success(`✅ Conectado a ${health.service} v${health.version}`);
    } catch (error) {
      // Si el servidor respondió con un motivo (ej. base de datos desactualizada), se muestra ese motivo
      const serverMessage = error instanceof HttpErrorResponse && error.status > 0 ? error.error?.message : null;
      await this.notify.error(null, serverMessage || 'La API no responde en esa URL. Revisa la IP y que XAMPP esté encendido.');
    }
  }

  async onLogin() {
    if (!this.email || !this.password) {
      await this.notify.info('Ingresa email y contraseña');
      return;
    }

    this.isLoading.set(true);
    try {
      await this.authService.login(this.email, this.password);
      this.password = '';
      this.router.navigateByUrl('/tabs/cuyos', { replaceUrl: true });
    } catch (error) {
      await this.notify.error(error);
    } finally {
      this.isLoading.set(false);
    }
  }
}
