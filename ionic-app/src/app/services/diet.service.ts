import { Injectable, inject } from '@angular/core';
import { ENDPOINTS } from '../core/api-endpoints';
import { ApiService } from '../core/api.service';
import { SyncService } from '../core/sync.service';
import {
  EvaluationDetail,
  EvaluationListResponse,
  EvaluationRequest,
  EvaluationResponse,
  EvaluationSummary,
  Food,
  FoodListResponse,
} from '../interfaces';

/** Alimentos y evaluaciones de dieta (/api/foods y /api/evaluations). */
@Injectable({ providedIn: 'root' })
export class DietService {
  private api = inject(ApiService);
  private sync = inject(SyncService);

  async getFoods(): Promise<Food[]> {
    const data = await this.api.getCached<FoodListResponse>(ENDPOINTS.foods);
    return data.foods;
  }

  /** Historial de evaluaciones; si se pasa cuyoId, solo las de ese cuyo. */
  async getHistory(cuyoId?: number): Promise<EvaluationSummary[]> {
    const realId = cuyoId ? this.sync.resolveId(cuyoId) : undefined;
    if (realId !== undefined && realId < 0) {
      return []; // cuyo creado offline: aún no tiene historial en el servidor
    }
    const path = realId ? ENDPOINTS.cuyoEvaluations(realId) : ENDPOINTS.evaluations;
    const data = await this.api.getCached<EvaluationListResponse>(path);
    return this.sync.applyToEvaluations(data.evaluations);
  }

  async getEvaluation(id: number): Promise<EvaluationDetail> {
    const data = await this.api.getCached<EvaluationResponse>(ENDPOINTS.evaluation(id));
    return data.evaluation;
  }

  /**
   * Envía la dieta al backend para evaluarla y guardarla.
   * Sin conexión, la deja en la cola offline y devuelve null (se evaluará al reconectar).
   */
  async evaluate(request: EvaluationRequest, cuyoName: string): Promise<EvaluationDetail | null> {
    const data = await this.sync.run<EvaluationResponse>({ type: 'evaluation:create', data: request, label: cuyoName });
    return data?.evaluation ?? null;
  }

  /** Devuelve true si quedó pendiente de eliminar en el servidor (sin conexión). */
  async deleteEvaluation(id: number, label: string): Promise<boolean> {
    const data = await this.sync.run({ type: 'evaluation:delete', evaluation_id: id, label });
    return data === null;
  }
}
