import { Injectable, inject } from '@angular/core';
import { ENDPOINTS } from '../core/api-endpoints';
import { ApiError } from '../core/api-error';
import { ApiService } from '../core/api.service';
import { SyncService, newTempId } from '../core/sync.service';
import { Cuyo, CuyoForm, CuyoListResponse, CuyoResponse } from '../interfaces';

/**
 * CRUD de cuyos contra /api/cuyos, con soporte offline:
 * - Lecturas: caché local + cambios pendientes aplicados encima (SyncService).
 * - Escrituras: si no hay conexión quedan en la cola y el cuyo devuelto trae pending_sync = true.
 */
@Injectable({ providedIn: 'root' })
export class CuyoService {
  private api = inject(ApiService);
  private sync = inject(SyncService);

  async list(): Promise<Cuyo[]> {
    const data = await this.api.getCached<CuyoListResponse>(ENDPOINTS.cuyos);
    return this.sync.applyToCuyos(data.cuyos);
  }

  async get(id: number): Promise<Cuyo> {
    const realId = this.sync.resolveId(id);
    // Creado offline y todavía sin sincronizar: solo existe en la cola
    const server = realId > 0 ? [(await this.api.getCached<CuyoResponse>(ENDPOINTS.cuyo(realId))).cuyo] : [];
    const cuyo = this.sync.applyToCuyos(server).find((item) => item.id === realId);
    if (!cuyo) {
      throw new ApiError('El cuyo no existe', 'not_found');
    }
    return cuyo;
  }

  async create(form: CuyoForm): Promise<Cuyo> {
    const tempId = newTempId();
    const data = await this.sync.run<CuyoResponse>({ type: 'cuyo:create', temp_id: tempId, data: form, label: form.name });
    return data?.cuyo ?? this.get(tempId);
  }

  async update(id: number, form: CuyoForm): Promise<Cuyo> {
    const data = await this.sync.run<CuyoResponse>({ type: 'cuyo:update', cuyo_id: id, data: form, label: form.name });
    return data?.cuyo ?? this.get(id);
  }

  /** Devuelve true si quedó pendiente de eliminar en el servidor (sin conexión). */
  async remove(id: number, name: string): Promise<boolean> {
    const data = await this.sync.run({ type: 'cuyo:delete', cuyo_id: id, label: name });
    return data === null;
  }
}
