import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { LocationError, LocationService } from '../../services/location.service';
import { ContextService } from '../../services/context.service';
import { batteryLabel, formatDistance, LIMITS, zoneLabel } from '../../shared/context-rules';

/** Radios que puede elegir el usuario para la zona de la casa (m). */
const RADII = [200, 500, 1000];

/**
 * Contexto y reglas: muestra en vivo las variables de contexto, la casa de los cuyos
 * y cada regla con sus condiciones (cumplida o no) y la acción que provoca.
 */
@Component({
  selector: 'app-context',
  imports: [IonicModule, DatePipe, DecimalPipe],
  templateUrl: './context.page.html',
  styleUrls: ['./context.page.scss'],
})
export class ContextPage {
  readonly contextService = inject(ContextService);
  private location = inject(LocationService);

  readonly radii = RADII;
  readonly lowBattery = LIMITS.lowBattery;
  readonly ctx = this.contextService.context;
  readonly home = this.contextService.home;
  readonly position = this.location.lastPosition;
  readonly selectedRadius = signal(this.home()?.radius ?? 500);
  readonly isSavingHome = signal(false);
  readonly homeError = signal('');

  readonly zoneText = computed(() => zoneLabel(this.ctx()));
  readonly batteryText = computed(() => batteryLabel(this.ctx().battery));
  readonly radiusText = computed(() => formatDistance(this.home()?.radius ?? 0));

  ionViewWillEnter() {
    void this.contextService.refresh(true);
  }

  refresh() {
    void this.contextService.refresh(true);
  }

  /** Guarda la ubicación actual como la casa (pide la ubicación si todavía no hay una). */
  async saveHome() {
    this.homeError.set('');
    this.isSavingHome.set(true);
    try {
      await this.location.getCurrentPosition();
      this.contextService.saveHome(this.selectedRadius());
    } catch (error) {
      this.homeError.set(error instanceof LocationError ? error.message : 'No se pudo obtener tu ubicación.');
    } finally {
      this.isSavingHome.set(false);
    }
  }

  changeRadius(value: unknown) {
    const radius = Number(value);
    this.selectedRadius.set(radius);
    this.contextService.setRadius(radius);
  }
}
