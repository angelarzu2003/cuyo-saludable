import { Component, computed, input } from '@angular/core';
import { HISTORY_SIZE } from '../services/motion.service';
import { LEVEL_LIMITS } from './motion';

const WIDTH = 320;
const HEIGHT = 110;
/** Tope del eje vertical (m/s²): lo que pase de aquí se dibuja en el borde. */
const MAX = 10;

/** Geometría de la gráfica (función pura: se prueba sin Angular). */
export function buildMotionChart(points: number[]) {
  const y = (value: number) => HEIGHT - (Math.min(value, MAX) / MAX) * HEIGHT;
  const step = WIDTH / (HISTORY_SIZE - 1);
  // Los puntos más recientes quedan a la derecha
  const offset = HISTORY_SIZE - points.length;
  const line = points.map((value, i) => `${i === 0 ? 'M' : 'L'}${((offset + i) * step).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
  return {
    line,
    area: points.length > 1 ? `${line} L${WIDTH},${HEIGHT} L${(offset * step).toFixed(1)},${HEIGHT} Z` : '',
    movimientoY: y(LEVEL_LIMITS.movimiento),
    sacudidaY: y(LEVEL_LIMITS.sacudida),
  };
}

/** Gráfica en vivo de la intensidad del movimiento, con las líneas de "movimiento" y "sacudida". */
@Component({
  selector: 'app-motion-chart',
  template: `
    <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" role="img" aria-label="Intensidad del movimiento en los últimos segundos">
      <rect [attr.width]="width" [attr.height]="chart().sacudidaY" fill="#fef2f2" />
      <rect [attr.y]="chart().sacudidaY" [attr.width]="width" [attr.height]="chart().movimientoY - chart().sacudidaY" fill="#fffbeb" />
      <line x1="0" [attr.x2]="width" [attr.y1]="chart().sacudidaY" [attr.y2]="chart().sacudidaY" class="limit danger" />
      <line x1="0" [attr.x2]="width" [attr.y1]="chart().movimientoY" [attr.y2]="chart().movimientoY" class="limit warn" />
      <text x="4" [attr.y]="chart().sacudidaY - 4">Sacudida (4 m/s²)</text>
      <text x="4" [attr.y]="chart().movimientoY - 4">Movimiento (1.5)</text>
      <path [attr.d]="chart().area" fill="rgba(46, 158, 107, 0.18)" />
      <path [attr.d]="chart().line" fill="none" stroke="#2e9e6b" stroke-width="2" stroke-linejoin="round" />
    </svg>
  `,
  styles: `
    svg { display: block; width: 100%; height: auto; border-radius: 12px; background: #f6faf8; }
    .limit { stroke-width: 1; stroke-dasharray: 4 3; }
    .danger { stroke: #dc2626; }
    .warn { stroke: #d97706; }
    text { font-size: 9px; fill: #6b7280; }
  `,
})
export class MotionChartComponent {
  readonly points = input<number[]>([]);
  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly chart = computed(() => buildMotionChart(this.points()));
}
