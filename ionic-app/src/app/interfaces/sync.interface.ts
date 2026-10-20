import { CuyoForm } from './cuyo.interface';
import { EvaluationRequest } from './evaluation.interface';

/** Por qué no hay conexión: el dispositivo no tiene internet o el servidor no responde. */
export type OfflineReason = 'sin-internet' | 'servidor';

/** Datos comunes de toda operación guardada en la cola de sincronización. */
interface BaseOperation {
  /** Identificador único (UUID). El servidor lo usa como client_id para no duplicar reintentos. */
  local_id: string;
  created_at: string;
  /** Texto para mostrar en pantalla, ej. el nombre del cuyo. */
  label: string;
}

/**
 * Cambio hecho sin conexión que espera ser enviado al servidor (cola "outbox").
 * Los cuyos creados offline usan un id temporal NEGATIVO hasta que el servidor les asigna el real.
 */
export type PendingOperation =
  | (BaseOperation & { type: 'cuyo:create'; temp_id: number; data: CuyoForm })
  | (BaseOperation & { type: 'cuyo:update'; cuyo_id: number; data: CuyoForm })
  | (BaseOperation & { type: 'cuyo:delete'; cuyo_id: number })
  | (BaseOperation & { type: 'evaluation:create'; data: EvaluationRequest })
  | (BaseOperation & { type: 'evaluation:delete'; evaluation_id: number });

export type OperationType = PendingOperation['type'];

/** Operación tal como la piden los servicios (el id y la fecha los agrega SyncService). */
export type NewOperation = {
  [K in OperationType]: Omit<Extract<PendingOperation, { type: K }>, 'local_id' | 'created_at'>;
}[OperationType];
