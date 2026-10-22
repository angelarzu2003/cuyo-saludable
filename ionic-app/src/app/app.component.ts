import { Component, effect, inject } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { addIcons } from 'ionicons';
import {
  add,
  addCircle,
  alertCircle,
  camera,
  checkmarkCircle,
  close,
  closeCircle,
  cloudDoneOutline,
  cloudOfflineOutline,
  cloudUploadOutline,
  createOutline,
  images,
  logOutOutline,
  nutrition,
  paw,
  personCircle,
  pulseOutline,
  removeCircleOutline,
  syncOutline,
  trendingUp,
  time,
  trashOutline,
} from 'ionicons/icons';
import { ConnectivityService } from './core/connectivity.service';
import { LoadingService } from './core/loading.service';
import { SyncService } from './core/sync.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent {
  readonly loading = inject(LoadingService);

  constructor() {
    // Íconos incluidos en el bundle: así se ven aunque no haya conexión
    addIcons({
      add, addCircle, alertCircle, camera, checkmarkCircle, close, closeCircle, cloudDoneOutline, cloudOfflineOutline,
      cloudUploadOutline, createOutline, images, logOutOutline, nutrition, paw, personCircle, pulseOutline,
      removeCircleOutline, syncOutline, time, trashOutline, trendingUp,
    });

    // Al abrir la app: envía lo que quedó pendiente y actualiza la copia local
    inject(SyncService).sync({ refresh: true });

    // Identificación visual: sin conexión, las barras superiores cambian a gris (ver global.scss)
    const connectivity = inject(ConnectivityService);
    effect(() => document.body.classList.toggle('app-offline', !connectivity.isOnline()));

    // Si se publicó una versión nueva de la app, se recarga para usarla
    const swUpdate = inject(SwUpdate);
    if (swUpdate.isEnabled) {
      swUpdate.versionUpdates.subscribe((event) => {
        if (event.type === 'VERSION_READY') {
          document.location.reload();
        }
      });
    }
  }
}
