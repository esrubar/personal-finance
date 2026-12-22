import type { Auditable } from './auditable';

export interface MinimalCategory {
  _id: string;
  name: string;
}

export type CategoryType = 'income' | 'expense';

export interface Category extends MinimalCategory {
  type?: CategoryType;
  isCalculable?: boolean;
  isEnabled: boolean;
  userId?: string;
  auditable?: Auditable;
}

/**
 * Categorías que se pueden usar para un tipo de movimiento: las de ese tipo y las que no tienen
 * tipo (categorías antiguas). `keepId` mantiene además esa categoría aunque sea del otro tipo,
 * para que al editar un movimiento no se pierda la que ya tiene asignada.
 */
export const categoriesForType = <C extends Category>(
  categories: C[],
  type: CategoryType,
  keepId?: string
): C[] => categories.filter((c) => !c.type || c.type === type || c._id === keepId);
