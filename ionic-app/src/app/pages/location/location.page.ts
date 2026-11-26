import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { LocationError, LocationService } from '../../services/location.service';
import { ContextService } from '../../services/context.service';
import { WeatherService } from '../../services/weather.service';
import { assessClimate, toDms, weatherDescription } from '../../shared/climate';
import { zoneLabel } from '../../shared/context-rules';
import { ConnectionStatusComponent } from '../../shared/connection-status.component';
import { LocationMapComponent } from '../../shared/location-map.component';
import { OfflineBannerComponent } from '../../shared/offline-banner.component';
import { GeoPoint, LocationErrorKind } from '../../interfaces';

/** Una ubicación de más de 5 minutos se marca como "Guardada". */
const STALE_POSITION_MS = 5 * 60_000;

/**
 * Entorno de tus cuyos: geolocalización real + clima local.
 * 1. Explica para qué se usa la ubicación ANTES de pedir el permiso.
 * 2. Pide el permiso y obtiene latitud y longitud.
 * 3. Muestra las coordenadas, la precisión y un mapa.
 * 4. Consulta el clima en ese punto y evalúa el riesgo de calor o frío para los cuyos.
 */
@Component({
  selector: 'app-location',
  imports: [IonicModule, RouterLink, DatePipe, DecimalPipe, LocationMapComponent, OfflineBannerComponent, ConnectionStatusComponent],
  templateUrl: './location.page.html',
  styleUrls: ['./location.page.scss'],
})
export class LocationPage {
  private locationService = inject(LocationService);
  private weatherService = inject(WeatherService);
  /** Reglas de contexto: zona respecto a la casa y ahorro de batería (R4 oculta el mapa). */
  readonly contextService = inject(ContextService);

  readonly isNative = Capacitor.isNativePlatform();
  readonly permission = this.locationService.permission;
  readonly position = this.locationService.lastPosition;

  isLocating = signal(false);
  locationError = signal<LocationErrorKind | null>(null);
  errorMessage = signal('');
  /** true si la posición mostrada es la guardada de otra vez (no la actual). */
  /**
   * La posición se considera "guardada" (vieja) por su antigüedad real, no por quién la obtuvo:
   * el servicio de contexto también la actualiza en segundo plano (reglas de contexto, v2.3).
   */
  private readonly now = signal(Date.now());
  readonly isStalePosition = computed(() => {
    const position = this.position();
    return position !== null && this.now() - position.timestamp > STALE_POSITION_MS;
  });

  /** El mismo signal que usan las reglas de contexto: si el clima se actualiza solo (regla R1), aquí se ve. */
  readonly weather = this.weatherService.last;
  isLoadingWeather = signal(false);
  weatherError = signal(false);

  readonly climate = computed(() => {
    const weather = this.weather();
    return weather ? assessClimate(weather) : null;
  });
  readonly zone = computed(() => zoneLabel(this.contextService.context()));
  readonly latitudeDms = computed(() => (this.position() ? toDms(this.position()!.latitude, true) : ''));
  readonly longitudeDms = computed(() => (this.position() ? toDms(this.position()!.longitude, false) : ''));
  readonly description = computed(() => (this.weather() ? weatherDescription(this.weather()!.weatherCode) : ''));

  ionViewWillEnter() {
    this.now.set(Date.now());
    this.locationService.checkPermission();
  }

  /** Pide el permiso (si hace falta), obtiene la ubicación y después el clima. */
  async locate() {
    this.isLocating.set(true);
    this.locationError.set(null);
    try {
      const point = await this.locationService.getCurrentPosition();
      await this.loadWeather(point);
    } catch (error) {
      const locationError = error instanceof LocationError ? error : null;
      this.locationError.set(locationError?.kind ?? 'unavailable');
      this.errorMessage.set(locationError?.message ?? 'No se pudo obtener la ubicación.');
    } finally {
      this.isLocating.set(false);
    }
  }

  private async loadWeather(point: GeoPoint) {
    this.isLoadingWeather.set(true);
    this.weatherError.set(false);
    try {
      await this.weatherService.getWeather(point);
    } catch {
      // Sin internet: se queda el último clima guardado (si hay) y se avisa
      this.weatherError.set(true);
    } finally {
      this.isLoadingWeather.set(false);
    }
  }
}
