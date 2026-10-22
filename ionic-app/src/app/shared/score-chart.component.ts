import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { EvaluationSummary, HealthLevel } from '../interfaces';
import { HEALTH_LEVELS } from './health-levels';

/** Cuántas evaluaciones (las más recientes) se dibujan. */
const MAX_POINTS = 10;

// Medidas del área de dibujo (unidades del viewBox; el SVG se escala al ancho de la pantalla)
const WIDTH = 340;
const HEIGHT = 190;
const PAD = { top: 12, right: 14, bottom: 28, left: 32 };

/** Franjas de fondo: los mismos umbrales que usa el backend para el nivel (diet_evaluator.php). */
const BANDS: { level: HealthLevel; from: number; to: number }[] = [
  { level: 'excelente', from: 85, to: 100 },
  { level: 'buena', from: 60, to: 85 },
  { level: 'regular', from: 35, to: 60 },
  { level: 'peligro', from: 0, to: 35 },
];

export interface ChartPoint {
  x: number;
  y: number;
  evaluation: EvaluationSummary;
}

/**
 * Geometría de la gráfica (función pura, sin Angular: se prueba en score-chart.component.spec.ts).
 * Recibe el historial como lo da la API (más reciente primero) y lo dibuja de izquierda a derecha.
 */
export function buildScoreChart(evaluations: EvaluationSummary[]) {
  const sorted = [...evaluations]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
    .slice(-MAX_POINTS);

  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const y = (score: number) => PAD.top + plotH * (1 - score / 100);
  const step = sorted.length > 1 ? plotW / (sorted.length - 1) : 0;

  const points: ChartPoint[] = sorted.map((evaluation, i) => ({
    x: sorted.length > 1 ? PAD.left + i * step : PAD.left + plotW / 2,
    y: y(evaluation.score),
    evaluation,
  }));

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const baseline = y(0);
  const area = points.length > 1
    ? `${line} L${points.at(-1)!.x.toFixed(1)},${baseline} L${points[0].x.toFixed(1)},${baseline} Z`
    : '';

  const scores = sorted.map((e) => e.score);
  return {
    points,
    line: points.length > 1 ? line : '',
    area,
    bands: BANDS.map((band) => ({ ...band, y: y(band.to), height: y(band.from) - y(band.to) })),
    gridLines: [0, 35, 60, 85, 100].map((score) => ({ score, y: y(score) })),
    plot: { left: PAD.left, right: WIDTH - PAD.right, bottom: baseline, top: PAD.top },
    stats: {
      average: scores.length ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length) : 0,
      best: scores.length ? Math.max(...scores) : 0,
      trend: scores.length > 1 ? scores.at(-1)! - scores[0] : 0,
    },
  };
}

/**
 * Gráfica interactiva de la evolución del puntaje de la dieta de un cuyo.
 * - SVG propio (sin librerías): se adapta al ancho de la pantalla.
 * - Animación: la línea se "dibuja" y los puntos aparecen uno tras otro.
 * - Interacción: tocar (o enfocar con el teclado) un punto muestra su detalle debajo.
 */
@Component({
  selector: 'app-score-chart',
  imports: [IonicModule, RouterLink, DatePipe],
  template: `
    @if (chart().points.length > 0) {
      <div class="chart-card">
        <div class="stats">
          <div><span>Promedio</span><strong>{{ chart().stats.average }}</strong></div>
          <div><span>Mejor</span><strong>{{ chart().stats.best }}</strong></div>
          <div>
            <span>Tendencia</span>
            <strong [class.up]="chart().stats.trend > 0" [class.down]="chart().stats.trend < 0">
              {{ chart().stats.trend > 0 ? '▲ +' : chart().stats.trend < 0 ? '▼ ' : '' }}{{ chart().stats.trend }}
            </strong>
          </div>
        </div>

        <svg
          [attr.viewBox]="'0 0 ' + width + ' ' + height"
          role="img"
          [attr.aria-label]="'Evolución del puntaje: promedio ' + chart().stats.average + ' puntos'"
        >
          <defs>
            <linearGradient id="score-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="var(--ion-color-primary)" stop-opacity="0.35" />
              <stop offset="100%" stop-color="var(--ion-color-primary)" stop-opacity="0" />
            </linearGradient>
          </defs>

          <!-- Franjas de nivel de salud -->
          @for (band of chart().bands; track band.level) {
            <rect
              [attr.x]="chart().plot.left"
              [attr.y]="band.y"
              [attr.width]="chart().plot.right - chart().plot.left"
              [attr.height]="band.height"
              [style.fill]="'var(--ion-color-' + levels[band.level].color + ')'"
              opacity="0.09"
            />
          }
          @for (grid of chart().gridLines; track grid.score) {
            <line class="grid" [attr.x1]="chart().plot.left" [attr.x2]="chart().plot.right" [attr.y1]="grid.y" [attr.y2]="grid.y" />
            <text class="axis" [attr.x]="chart().plot.left - 6" [attr.y]="grid.y + 3" text-anchor="end">{{ grid.score }}</text>
          }

          <!-- Línea vertical del punto elegido -->
          @if (selectedPoint(); as p) {
            <line class="guide" [attr.x1]="p.x" [attr.x2]="p.x" [attr.y1]="chart().plot.top" [attr.y2]="chart().plot.bottom" />
          }

          @if (chart().line) {
            <path class="area" [attr.d]="chart().area" fill="url(#score-area)" />
            <path class="line" [attr.d]="chart().line" pathLength="1000" />
          }

          @for (p of chart().points; track p.evaluation.id; let i = $index) {
            <g
              class="point"
              [class.selected]="selectedIndex() === i"
              [style.animation-delay]="0.15 + i * 0.08 + 's'"
              tabindex="0"
              role="button"
              [attr.aria-label]="p.evaluation.score + ' puntos'"
              (click)="selectedIndex.set(i)"
              (keydown.enter)="selectedIndex.set(i)"
              (focus)="selectedIndex.set(i)"
            >
              <circle class="hit" [attr.cx]="p.x" [attr.cy]="p.y" r="14" />
              <circle
                class="dot"
                [attr.cx]="p.x"
                [attr.cy]="p.y"
                [attr.r]="selectedIndex() === i ? 7 : 5"
                [style.fill]="'var(--ion-color-' + levels[p.evaluation.level].color + ')'"
              />
            </g>
            <text class="axis" [attr.x]="p.x" [attr.y]="height - 10" text-anchor="middle">
              {{ p.evaluation.created_at | date: 'dd/MM' }}
            </text>
          }
        </svg>

        @if (selectedPoint(); as p) {
          <div class="tooltip" [style.border-color]="'var(--ion-color-' + levels[p.evaluation.level].color + ')'">
            <span class="emoji">{{ levels[p.evaluation.level].emoji }}</span>
            <div class="info">
              <strong>{{ p.evaluation.score }} pts · <span class="level">{{ p.evaluation.level }}</span></strong>
              <small>{{ p.evaluation.created_at | date: "dd/MM/yyyy 'a las' HH:mm" }}</small>
            </div>
            <ion-button size="small" fill="clear" [routerLink]="['/tabs/historial', p.evaluation.id]">Ver</ion-button>
          </div>
        }
        <p class="hint">Toca un punto para ver esa evaluación.</p>
      </div>
    }
  `,
  styles: `
    .chart-card {
      padding: 14px 12px 8px;
      margin-bottom: 16px;
      background: #fff;
      border-radius: 16px;
      box-shadow: var(--app-shadow);
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 6px;
      text-align: center;
    }
    .stats span {
      display: block;
      font-size: 0.72rem;
      color: var(--ion-color-medium);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .stats strong {
      font-size: 1.25rem;
    }
    .up {
      color: var(--ion-color-success-shade);
    }
    .down {
      color: var(--ion-color-danger);
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      max-height: 320px;
      overflow: visible;
      touch-action: manipulation;
    }
    .grid {
      stroke: #e5e7eb;
      stroke-width: 1;
    }
    .axis {
      font-size: 9px;
      fill: var(--ion-color-medium-shade);
    }
    .guide {
      stroke: var(--ion-color-medium);
      stroke-dasharray: 3 3;
    }
    .line {
      fill: none;
      stroke: var(--ion-color-primary);
      stroke-width: 2.5;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 1000;
      stroke-dashoffset: 1000;
      animation: draw 1.1s ease-out forwards;
    }
    .area {
      opacity: 0;
      animation: fade 0.6s 0.6s ease-out forwards;
    }
    .point {
      cursor: pointer;
      outline: none;
      opacity: 0;
      animation: pop 0.35s ease-out forwards;
    }
    .hit {
      fill: transparent;
    }
    .dot {
      stroke: #fff;
      stroke-width: 2;
      transition: r 0.2s;
    }
    .point.selected .dot,
    .point:focus-visible .dot {
      stroke: var(--ion-color-dark);
    }
    .tooltip {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 8px;
      padding: 8px 10px;
      border-left: 4px solid;
      border-radius: 10px;
      background: #f8fafc;
      animation: fade 0.25s ease-out;
    }
    .tooltip .emoji {
      font-size: 1.6rem;
    }
    .tooltip .info {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .tooltip .level {
      text-transform: capitalize;
    }
    .tooltip small {
      color: var(--ion-color-medium-shade);
    }
    .hint {
      margin: 6px 0 0;
      font-size: 0.75rem;
      text-align: center;
      color: var(--ion-color-medium);
    }
    @keyframes draw {
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes fade {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
    @keyframes pop {
      from {
        opacity: 0;
        transform: translateY(6px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }
  `,
})
export class ScoreChartComponent {
  readonly evaluations = input.required<EvaluationSummary[]>();

  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly levels = HEALTH_LEVELS;

  readonly chart = computed(() => buildScoreChart(this.evaluations()));
  /** Punto elegido; por defecto, la evaluación más reciente. */
  readonly selectedIndex = signal<number | null>(null);
  readonly selectedPoint = computed(() => {
    const points = this.chart().points;
    const index = this.selectedIndex() ?? points.length - 1;
    return points[Math.min(index, points.length - 1)] ?? null;
  });
}
