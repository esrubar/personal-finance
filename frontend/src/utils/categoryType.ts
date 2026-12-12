import type { CategoryType } from '../models/category';

/** Nombre que ve el usuario de cada tipo de categoría. */
export const categoryTypeLabels: Record<CategoryType, string> = {
  income: 'Ingreso',
  expense: 'Gasto',
};
