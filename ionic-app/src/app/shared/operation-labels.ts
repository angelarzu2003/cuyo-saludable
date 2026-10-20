import { OperationType } from '../interfaces';

/** Texto e ícono con que se muestra cada tipo de cambio pendiente de sincronizar. */
export const OPERATION_LABELS: Record<OperationType, { text: string; icon: string }> = {
  'cuyo:create': { text: 'Registrar cuyo', icon: 'add-circle' },
  'cuyo:update': { text: 'Editar cuyo', icon: 'create-outline' },
  'cuyo:delete': { text: 'Eliminar cuyo', icon: 'trash-outline' },
  'evaluation:create': { text: 'Evaluar dieta', icon: 'nutrition' },
  'evaluation:delete': { text: 'Eliminar evaluación', icon: 'trash-outline' },
};
