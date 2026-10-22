import { HealthLevel } from './evaluation.interface';

export type CuyoSex = 'macho' | 'hembra';

/** Datos que se llenan en el formulario de crear / editar cuyo. */
export interface CuyoForm {
  name: string;
  sex: CuyoSex;
  age_months: number;
  weight_g: number;
  /**
   * Foto como data URL ("data:image/jpeg;base64,...").
   * Al editar: si no viene, la foto no cambia; null la quita.
   */
  photo?: string | null;
}

/** Cuyo tal como lo devuelve la API (tabla cuyos + su última evaluación). */
export interface Cuyo extends CuyoForm {
  id: number;
  photo: string | null;
  last_score: number | null;
  last_level: HealthLevel | null;
  /** Solo en el dispositivo: true si tiene cambios hechos offline que aún no llegan al servidor. */
  pending_sync?: boolean;
}
