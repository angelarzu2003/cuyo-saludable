import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ActionSheetController, IonicModule } from '@ionic/angular/lazy';
import { NotifyService } from '../../core/notify.service';
import { CuyoService } from '../../services/cuyo.service';
import { PhotoService } from '../../services/photo.service';
import { ConnectionStatusComponent } from '../../shared/connection-status.component';
import { OfflineBannerComponent } from '../../shared/offline-banner.component';
import { CuyoForm, CuyoSex } from '../../interfaces';

/** Formulario para CREAR un cuyo (/cuyos/nuevo) o EDITARLO (/cuyos/:id/editar). */
@Component({
  selector: 'app-cuyo-form',
  imports: [IonicModule, ReactiveFormsModule, OfflineBannerComponent, ConnectionStatusComponent],
  templateUrl: './cuyo-form.page.html',
  styleUrls: ['./cuyo-form.page.scss'],
})
export class CuyoFormPage implements OnInit {
  private cuyoService = inject(CuyoService);
  private notify = inject(NotifyService);
  private photoService = inject(PhotoService);
  private actionSheetController = inject(ActionSheetController);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  /** id del cuyo a editar; null cuando se está creando uno nuevo. */
  readonly cuyoId = Number(this.route.snapshot.paramMap.get('id')) || null;
  isLoading = signal(this.cuyoId !== null); // solo al editar hay que traer los datos
  isSaving = signal(false);

  /** Foto actual (data URL) y si el usuario la cambió (al editar solo se envía si cambió). */
  photo = signal<string | null>(null);
  isProcessingPhoto = signal(false);
  private photoChanged = false;

  // Mismas reglas que valida el backend (api/cuyos.php)
  readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(50)]],
    sex: ['hembra' as CuyoSex, Validators.required],
    age_months: [6, [Validators.required, Validators.min(0), Validators.max(120)]],
    weight_g: [800, [Validators.required, Validators.min(50), Validators.max(3000)]],
  });

  async ngOnInit() {
    if (!this.cuyoId) {
      return;
    }
    // Modo edición: cargamos los datos actuales en el formulario
    try {
      const cuyo = await this.cuyoService.get(this.cuyoId);
      this.form.patchValue(cuyo);
      this.photo.set(cuyo.photo);
    } catch (error) {
      await this.notify.error(error);
      this.router.navigateByUrl('/tabs/cuyos', { replaceUrl: true });
    } finally {
      this.isLoading.set(false);
    }
  }

  /** Menú para tomar la foto con la cámara, elegirla de la galería o quitarla. */
  async choosePhoto() {
    const sheet = await this.actionSheetController.create({
      header: 'Foto de tu cuyo',
      buttons: [
        { text: 'Tomar foto', icon: 'camera', handler: () => void this.loadPhoto(() => this.photoService.takePhoto()) },
        {
          text: 'Elegir de la galería',
          icon: 'images',
          handler: () => void this.loadPhoto(() => this.photoService.chooseFromGallery()),
        },
        ...(this.photo()
          ? [{ text: 'Quitar foto', icon: 'trash-outline', role: 'destructive', handler: () => this.setPhoto(null) }]
          : []),
        { text: 'Cancelar', icon: 'close', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async loadPhoto(source: () => Promise<string | null>) {
    this.isProcessingPhoto.set(true);
    try {
      const photo = await source();
      if (photo) {
        this.setPhoto(photo);
      }
    } catch {
      await this.notify.error(null, 'No se pudo abrir la cámara o la galería. Revisa los permisos de la app.');
    } finally {
      this.isProcessingPhoto.set(false);
    }
  }

  private setPhoto(photo: string | null) {
    this.photo.set(photo);
    this.photoChanged = true;
  }

  async save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched(); // muestra los mensajes de error
      return;
    }

    this.isSaving.set(true);
    try {
      const data: CuyoForm = this.form.getRawValue();
      if (this.photoChanged || !this.cuyoId) {
        data.photo = this.photo();
      }
      const cuyo = this.cuyoId
        ? await this.cuyoService.update(this.cuyoId, data)
        : await this.cuyoService.create(data);

      if (cuyo.pending_sync) {
        await this.notify.info('💾 Guardado en el dispositivo. Se enviará al servidor al recuperar la conexión');
      } else {
        await this.notify.success(this.cuyoId ? 'Cuyo actualizado' : `¡${cuyo.name} fue registrado!`);
      }
      this.router.navigateByUrl(`/tabs/cuyos/${cuyo.id}`, { replaceUrl: true });
    } catch (error) {
      await this.notify.error(error);
    } finally {
      this.isSaving.set(false);
    }
  }
}
