import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { ContextService } from '../services/context.service';
import { WeatherService } from '../services/weather.service';
import { formatDistance } from './context-rules';

/**
 * Avisos de Mis cuyos que dependen del contexto. Cada bloque aparece solo si su regla está activa:
 * R2 alerta de clima · R1 clima de la casa · R3 sugerir traslado · R4 ahorro de batería.
 */
@Component({
  selector: 'app-context-banner',
  imports: [IonicModule, RouterLink, DatePipe],
  template: `
    @let d = context.decisions();
    @let ctx = context.context();

    @if (d.climateAlert && ctx.homeClimate; as climate) {
      <div class="banner alert" [class.frio]="climate.level === 'frio'">
        <strong><ion-icon name="warning"></ion-icon> {{ climate.title }}: {{ ctx.homeTemperature }} °C en casa</strong>
        <ul>
          @for (tip of climate.advice.slice(0, 2); track tip) {
            <li>{{ tip }}</li>
          }
        </ul>
        <small>Regla R2 · en casa, con internet y clima de riesgo</small>
      </div>
    } @else if (d.homeWeather && ctx.homeClimate; as climate) {
      <div class="banner ok">
        <strong><ion-icon name="home"></ion-icon> En casa · {{ ctx.homeTemperature }} °C · {{ climate.title }}</strong>
        <small>Regla R1 · el clima de la casa se actualiza solo</small>
      </div>
    } @else if (ctx.zone === 'casa' && !ctx.online) {
      <div class="banner muted">
        <strong><ion-icon name="cloud-offline-outline"></ion-icon> Sin internet: alertas de clima en pausa</strong>
        @if (weather.last(); as w) {
          <small>Último clima: {{ w.temperature }} °C, {{ w.fetchedAt | date: 'HH:mm' }}</small>
        }
      </div>
    }

    @if (d.suggestTrip) {
      <div class="banner trip">
        <strong><ion-icon name="car"></ion-icon> Estás a {{ distance() }} de casa</strong>
        <span>¿Llevas a tu cuyo? Activa el modo traslado para cuidar el viaje.</span>
        <ion-button size="small" routerLink="/tabs/traslado">Ir a Traslado</ion-button>
        <small>Regla R3 · fuera de casa y sin traslado en curso</small>
      </div>
    }

    @if (d.batterySaver) {
      <div class="banner saver">
        <strong><ion-icon name="battery-dead"></ion-icon> Batería al {{ ctx.battery?.level }} %: modo ahorro</strong>
        <small>Regla R4 · sin mapa, traslado sin gráfica ni vibración, clima sin actualizar solo</small>
      </div>
    }

    @if (ctx.zone === 'sin-casa') {
      <a class="banner link" routerLink="/tabs/perfil/contexto">
        <ion-icon name="home"></ion-icon> Define la casa de tus cuyos para activar los avisos según tu ubicación
      </a>
    } @else {
      <a class="rules-link" routerLink="/tabs/perfil/contexto">
        Reglas activas: {{ activeIds() || 'ninguna' }} · Ver contexto
      </a>
    }
  `,
  styles: `
    .banner { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; margin-bottom: 12px; border-radius: 14px;
      font-size: 0.9rem; border-left: 5px solid var(--ion-color-primary); background: #f0fdf4; color: inherit; text-decoration: none; }
    .banner strong { display: flex; align-items: center; gap: 6px; }
    .banner small { color: var(--ion-color-medium-shade); font-size: 0.75rem; }
    .banner ul { margin: 2px 0; padding-left: 18px; }
    .alert { background: #fef2f2; border-left-color: var(--ion-color-danger); }
    .alert.frio { background: #eff6ff; border-left-color: #2563eb; }
    .muted { background: #f1f5f9; border-left-color: #64748b; }
    .trip { background: #eff6ff; border-left-color: #2563eb; }
    .trip ion-button { align-self: flex-start; }
    .saver { background: #fffbeb; border-left-color: var(--ion-color-warning); }
    .link { flex-direction: row; align-items: center; gap: 8px; }
    .rules-link { display: block; margin: -4px 0 12px; font-size: 0.8rem; text-align: right; color: var(--ion-color-primary); }
  `,
})
export class ContextBannerComponent {
  readonly context = inject(ContextService);
  readonly weather = inject(WeatherService);
  readonly activeIds = computed(() => this.context.activeRules().map((rule) => rule.id).join(', '));
  readonly distance = computed(() => formatDistance(this.context.context().distanceToHome ?? 0));
}
