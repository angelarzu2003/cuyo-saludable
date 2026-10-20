import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AlertController, IonicModule, RefresherCustomEvent } from '@ionic/angular/lazy';
import { LoadingService } from '../../core/loading.service';
import { NotifyService } from '../../core/notify.service';
import { SyncService } from '../../core/sync.service';
import { DietService } from '../../services/diet.service';
import { ConnectionStatusComponent } from '../../shared/connection-status.component';
import { OfflineBannerComponent } from '../../shared/offline-banner.component';
import { EvaluationSummary } from '../../interfaces';
import { HEALTH_LEVELS } from '../../shared/health-levels';

/** Todas las evaluaciones: las pendientes (offline) y las guardadas en el servidor. */
@Component({
  selector: 'app-history',
  imports: [IonicModule, RouterLink, DatePipe, OfflineBannerComponent, ConnectionStatusComponent],
  templateUrl: './history.page.html',
})
export class HistoryPage {
  private dietService = inject(DietService);
  private notify = inject(NotifyService);
  private loading = inject(LoadingService);
  private alertController = inject(AlertController);
  readonly sync = inject(SyncService);

  readonly levels = HEALTH_LEVELS;
  evaluations = signal<EvaluationSummary[]>([]);
  isLoading = signal(true);

  constructor() {
    // Cuando se sincronizan pendientes, recargamos la lista
    this.sync.synced$.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  ionViewWillEnter() {
    this.load();
  }

  async load() {
    try {
      this.evaluations.set(await this.dietService.getHistory());
    } catch (error) {
      await this.notify.error(error);
    } finally {
      this.isLoading.set(false);
    }
  }

  /** Deslizar hacia abajo: intenta sincronizar pendientes y recarga. */
  async refresh(refresher: RefresherCustomEvent) {
    await this.sync.sync();
    await this.load();
    refresher.target.complete();
  }

  async confirmDelete(evaluation: EvaluationSummary) {
    const alert = await this.alertController.create({
      header: '¿Eliminar evaluación?',
      message: `Dieta de ${evaluation.cuyo_name} (${evaluation.score} pts).`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        // Sin esperar la promesa: la alerta se cierra y se ve el aviso "Eliminando..."
        { text: 'Eliminar', role: 'destructive', handler: () => void this.delete(evaluation) },
      ],
    });
    await alert.present();
  }

  private async delete(evaluation: EvaluationSummary) {
    try {
      const label = `${evaluation.cuyo_name} (${evaluation.score} pts)`;
      const queued = await this.loading.run('Eliminando evaluación...', () =>
        this.dietService.deleteEvaluation(evaluation.id, label),
      );
      this.evaluations.update((list) => list.filter((item) => item.id !== evaluation.id));
      await (queued
        ? this.notify.info('💾 Se eliminará del servidor al recuperar la conexión')
        : this.notify.success('Evaluación eliminada'));
    } catch (error) {
      await this.notify.error(error);
    }
  }
}
