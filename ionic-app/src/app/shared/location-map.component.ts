import { Component, computed, input, signal } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';

const TILE = 256;
const ZOOM = 16;

/**
 * Geometría del mapa (función pura, probada en location-map.component.spec.ts):
 * en qué teselas de OpenStreetMap cae la coordenada y en qué pixel exacto de ellas.
 * Proyección Web Mercator, la misma que usan OSM y Google Maps.
 */
export function tileView(latitude: number, longitude: number, accuracy: number, zoom = ZOOM) {
  const n = 2 ** zoom;
  const latRad = (latitude * Math.PI) / 180;
  const x = ((longitude + 180) / 360) * n;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tileX = Math.floor(x);
  const tileY = Math.floor(y);

  // Metros por pixel a esa latitud y zoom: sirve para dibujar el círculo de precisión
  const metersPerPixel = (156543.03392 * Math.cos(latRad)) / n;

  return {
    zoom,
    tileX,
    tileY,
    /** Posición del punto dentro de la cuadrícula de 3x3 teselas, en pixeles. */
    pointX: TILE + (x - tileX) * TILE,
    pointY: TILE + (y - tileY) * TILE,
    accuracyRadius: Math.max(10, accuracy / metersPerPixel),
    tiles: [-1, 0, 1].flatMap((dy) =>
      [-1, 0, 1].map((dx) => ({
        url: `https://tile.openstreetmap.org/${zoom}/${tileX + dx}/${tileY + dy}.png`,
        left: (dx + 1) * TILE,
        top: (dy + 1) * TILE,
      })),
    ),
  };
}

/** Mapa de la ubicación con marcador y círculo de precisión (teselas de OpenStreetMap). */
@Component({
  selector: 'app-location-map',
  imports: [IonicModule],
  template: `
    <div class="map" role="img" [attr.aria-label]="'Mapa de la ubicación ' + latitude() + ', ' + longitude()">
      <div class="grid" [style.left]="'calc(50% - ' + view().pointX + 'px)'" [style.top]="'calc(50% - ' + view().pointY + 'px)'">
        @for (tile of view().tiles; track tile.url) {
          <img [src]="tile.url" alt="" [style.left.px]="tile.left" [style.top.px]="tile.top" (error)="failed.set(true)" />
        }
      </div>
      <span class="accuracy" [style.width.px]="view().accuracyRadius * 2" [style.height.px]="view().accuracyRadius * 2"></span>
      <ion-icon class="pin" name="location"></ion-icon>
      @if (failed()) {
        <span class="offline">Mapa no disponible sin conexión</span>
      }
      <span class="credit">© OpenStreetMap</span>
    </div>
  `,
  styles: `
    .map {
      position: relative;
      height: 220px;
      overflow: hidden;
      border-radius: 14px;
      background: #e8eef0;
    }
    .grid {
      position: absolute;
      width: 768px;
      height: 768px;
    }
    .grid img {
      position: absolute;
      width: 256px;
      height: 256px;
    }
    .accuracy {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      border-radius: 50%;
      background: rgba(46, 158, 107, 0.18);
      border: 2px solid rgba(46, 158, 107, 0.7);
    }
    .pin {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -100%);
      font-size: 38px;
      color: var(--ion-color-danger);
      filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35));
      animation: drop 0.45s ease-out;
    }
    .offline {
      position: absolute;
      inset: auto 0 34px;
      text-align: center;
      font-size: 0.8rem;
      color: var(--ion-color-medium-shade);
    }
    .credit {
      position: absolute;
      right: 6px;
      bottom: 4px;
      padding: 1px 6px;
      font-size: 0.65rem;
      color: #333;
      background: rgba(255, 255, 255, 0.8);
      border-radius: 4px;
    }
    @keyframes drop {
      from {
        opacity: 0;
        transform: translate(-50%, -160%);
      }
    }
  `,
})
export class LocationMapComponent {
  readonly latitude = input.required<number>();
  readonly longitude = input.required<number>();
  readonly accuracy = input(20);

  readonly failed = signal(false);
  readonly view = computed(() => tileView(this.latitude(), this.longitude(), this.accuracy()));
}
