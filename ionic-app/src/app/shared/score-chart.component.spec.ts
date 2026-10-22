import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EvaluationSummary, HealthLevel } from '../interfaces';
import { ScoreChartComponent, buildScoreChart } from './score-chart.component';

const evaluation = (id: number, score: number, level: HealthLevel, day: number): EvaluationSummary => ({
  id,
  cuyo_id: 1,
  cuyo_name: 'Pelusa',
  score,
  level,
  created_at: `2026-10-${String(day).padStart(2, '0')} 10:00:00`,
});

// La API devuelve el historial del más reciente al más antiguo
const history = [evaluation(3, 95, 'excelente', 20), evaluation(2, 70, 'buena', 15), evaluation(1, 30, 'peligro', 10)];

describe('buildScoreChart (geometría de la gráfica)', () => {
  it('ordena de la más antigua a la más reciente, de izquierda a derecha', () => {
    const { points } = buildScoreChart(history);

    expect(points.map((p) => p.evaluation.id)).toEqual([1, 2, 3]);
    expect(points[0].x).toBeLessThan(points[1].x);
    expect(points[1].x).toBeLessThan(points[2].x);
  });

  it('un puntaje más alto se dibuja más arriba (y menor en SVG)', () => {
    const { points, plot } = buildScoreChart(history);

    expect(points[2].y).toBeLessThan(points[1].y);
    expect(points[1].y).toBeLessThan(points[0].y);
    expect(points.every((p) => p.y >= plot.top && p.y <= plot.bottom)).toBe(true);
  });

  it('calcula promedio, mejor puntaje y tendencia (último - primero)', () => {
    expect(buildScoreChart(history).stats).toEqual({ average: 65, best: 95, trend: 65 });
  });

  it('con una sola evaluación muestra el punto pero no la línea', () => {
    const chart = buildScoreChart([evaluation(1, 80, 'buena', 10)]);

    expect(chart.points.length).toBe(1);
    expect(chart.line).toBe('');
    expect(chart.stats.trend).toBe(0);
  });

  it('dibuja como máximo las 10 evaluaciones más recientes', () => {
    const many = Array.from({ length: 14 }, (_, i) => evaluation(i + 1, 50, 'regular', i + 1));

    const { points } = buildScoreChart(many);

    expect(points.length).toBe(10);
    expect(points[0].evaluation.id).toBe(5);
  });
});

describe('ScoreChartComponent (interacción)', () => {
  function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ScoreChartComponent);
    fixture.componentRef.setInput('evaluations', history);
    fixture.detectChanges();
    return fixture;
  }

  it('dibuja un punto por evaluación y muestra la más reciente por defecto', () => {
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;

    expect(element.querySelectorAll('g.point').length).toBe(3);
    expect(element.querySelector('.tooltip')?.textContent).toContain('95 pts');
  });

  it('al tocar un punto muestra los datos de esa evaluación', () => {
    const fixture = render();
    const element: HTMLElement = fixture.nativeElement;

    element.querySelectorAll<SVGGElement>('g.point')[0].dispatchEvent(new Event('click'));
    fixture.detectChanges();

    expect(element.querySelector('.tooltip')?.textContent).toContain('30 pts');
    expect(element.querySelectorAll('g.point')[0].classList).toContain('selected');
  });
});
