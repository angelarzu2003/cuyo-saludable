import { Component, inject } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { SyncService } from '../../core/sync.service';
import { MotionService } from '../../services/motion.service';

/** Contenedor con la barra de pestañas inferior. Cada pestaña es una ruta hija. */
@Component({
  selector: 'app-tabs',
  imports: [IonicModule],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="cuyos">
          <ion-icon name="paw"></ion-icon>
          <ion-label>Mis cuyos</ion-label>
        </ion-tab-button>

        <ion-tab-button tab="evaluar">
          <ion-icon name="nutrition"></ion-icon>
          <ion-label>Evaluar</ion-label>
        </ion-tab-button>

        <ion-tab-button tab="historial">
          <ion-icon name="time"></ion-icon>
          <ion-label>Historial</ion-label>
          @if (sync.pendingEvaluations().length > 0) {
            <ion-badge color="warning">{{ sync.pendingEvaluations().length }}</ion-badge>
          }
        </ion-tab-button>

        <ion-tab-button tab="entorno">
          <ion-icon name="location"></ion-icon>
          <ion-label>Entorno</ion-label>
        </ion-tab-button>

        <ion-tab-button tab="traslado">
          <ion-icon name="car"></ion-icon>
          <ion-label>Traslado</ion-label>
          @if (motion.isRunning()) {
            <ion-badge color="danger">•</ion-badge>
          }
        </ion-tab-button>

        <ion-tab-button tab="perfil">
          <ion-icon name="person-circle"></ion-icon>
          <ion-label>Perfil</ion-label>
          <!-- Total de cambios sin sincronizar (el detalle está en Perfil) -->
          @if (sync.queue().length > 0) {
            <ion-badge color="warning">{{ sync.queue().length }}</ion-badge>
          }
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  readonly sync = inject(SyncService);
  /** Punto rojo en la pestaña mientras se están leyendo los sensores. */
  readonly motion = inject(MotionService);
}
