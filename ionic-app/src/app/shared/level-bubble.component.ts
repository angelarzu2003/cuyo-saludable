import { Component, computed, input } from '@angular/core';
import { Vector3 } from '../interfaces';
import { bubbleOffset, TILT_LIMIT, tiltAngle } from './motion';

/** Radio (en px) que puede recorrer la burbuja desde el centro. */
const TRAVEL = 46;

/**
 * Nivel de burbuja hecho con el acelerómetro: con el teléfono acostado sobre la transportadora,
 * la burbuja se va hacia el lado más alto. Dentro del círculo interior está nivelada.
 */
@Component({
  selector: 'app-level-bubble',
  template: `
    <div class="level" [class.tilted]="isTilted()">
      <div class="ring"></div>
      <div class="bubble" [style.transform]="transform()"></div>
    </div>
  `,
  styles: `
    .level { position: relative; width: 120px; height: 120px; margin: 0 auto; border-radius: 50%;
      background: radial-gradient(circle, #ecfdf5 0%, #d1fae5 100%); border: 2px solid #2e9e6b; }
    .ring { position: absolute; inset: 38px; border-radius: 50%; border: 2px dashed #2e9e6b; }
    .bubble { position: absolute; top: 48px; left: 48px; width: 24px; height: 24px; border-radius: 50%;
      background: #2e9e6b; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25); transition: transform 0.12s linear; }
    .tilted { border-color: #d97706; background: radial-gradient(circle, #fffbeb 0%, #fde68a 100%); }
    .tilted .bubble { background: #d97706; }
  `,
})
export class LevelBubbleComponent {
  readonly gravity = input<Vector3 | null>(null);

  readonly isTilted = computed(() => {
    const gravity = this.gravity();
    return gravity !== null && tiltAngle(gravity) > TILT_LIMIT;
  });

  readonly transform = computed(() => {
    const gravity = this.gravity();
    const { x, y } = gravity ? bubbleOffset(gravity) : { x: 0, y: 0 };
    return `translate(${(x * TRAVEL).toFixed(1)}px, ${(y * TRAVEL).toFixed(1)}px)`;
  });
}
