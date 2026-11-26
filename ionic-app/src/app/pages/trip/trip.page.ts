import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { MotionErrorKind } from '../../interfaces';
import { MotionError, MotionService } from '../../services/motion.service';
import { ConnectionStatusComponent } from '../../shared/connection-status.component';
import { LevelBubbleComponent } from '../../shared/level-bubble.component';
import { formatDuration, LEVEL_INFO, TILT_LIMIT, tiltAngle } from '../../shared/motion';
import { MotionChartComponent } from '../../shared/motion-chart.component';
import { OfflineBannerComponent } from '../../shared/offline-banner.component';

/**
 * Modo traslado: lee el acelerómetro, el giroscopio y la orientación del teléfono
 * mientras llevas a tu cuyo (por ejemplo al veterinario) y mide qué tan movido fue el viaje.
 */
@Component({
  selector: 'app-trip',
  imports: [IonicModule, DecimalPipe, MotionChartComponent, LevelBubbleComponent, OfflineBannerComponent, ConnectionStatusComponent],
  templateUrl: './trip.page.html',
  styleUrls: ['./trip.page.scss'],
})
export class TripPage {
  readonly motion = inject(MotionService);
  readonly levels = LEVEL_INFO;
  readonly tiltLimit = TILT_LIMIT;

  errorKind = signal<MotionErrorKind | null>(null);
  errorMessage = signal('');
  isStarting = signal(false);

  /** Gravedad filtrada: la burbuja sigue la inclinación real y no salta con cada bache. */
  readonly gravity = this.motion.gravity;
  readonly tilt = computed(() => (this.gravity() ? tiltAngle(this.gravity()!) : null));
  /** Resumen en vivo: se recalcula con cada punto nuevo de la gráfica. */
  readonly live = computed(() => {
    this.motion.history();
    return this.motion.liveSummary();
  });
  readonly result = computed(() => (this.motion.isRunning() ? this.live() : this.motion.summary()));
  readonly duration = computed(() => formatDuration(this.result()?.durationMs ?? 0));

  async toggle() {
    if (this.motion.isRunning()) {
      await this.motion.stop();
      return;
    }
    this.errorKind.set(null);
    this.isStarting.set(true);
    try {
      await this.motion.start((error) => this.showError(error));
    } catch (error) {
      this.showError(error instanceof MotionError ? error : new MotionError('unsupported', 'No se pudieron leer los sensores.'));
    } finally {
      this.isStarting.set(false);
    }
  }

  private showError(error: MotionError) {
    this.errorKind.set(error.kind);
    this.errorMessage.set(error.message);
  }
}
