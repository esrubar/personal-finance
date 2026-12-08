import { z } from 'zod';
import { fieldError, numberField, objectIdField } from '../validation/common';

/**
 * Cuerpo para crear un presupuesto (lista blanca): `_id`, `auditable` y cualquier otro campo se
 * descartan. Aquí solo se rechaza una categoría con un id mal formado; que exista y sea del
 * usuario lo comprueba el servicio.
 */
export const createCategoryBudgetSchema = z.object({
  categoryId: objectIdField('La categoría es obligatoria', 'La categoría no es válida'),
  month: z
    .number({ error: fieldError('El mes es obligatorio', 'El mes debe ser un número') })
    .int('El mes debe estar entre 1 y 12')
    .min(1, 'El mes debe estar entre 1 y 12')
    .max(12, 'El mes debe estar entre 1 y 12'),
  year: z
    .number({ error: fieldError('El año es obligatorio', 'El año debe ser un número') })
    .int('El año debe estar entre 2000 y 2100')
    .min(2000, 'El año debe estar entre 2000 y 2100')
    .max(2100, 'El año debe estar entre 2000 y 2100'),
  budgetAmount: numberField('El importe es obligatorio', 'El importe debe ser un número').min(
    0,
    'El importe no puede ser negativo',
  ),
});

/** Cuerpo para editar un presupuesto: los mismos campos, todos opcionales. */
export const updateCategoryBudgetSchema = createCategoryBudgetSchema.partial();

export type CreateCategoryBudgetInput = z.infer<typeof createCategoryBudgetSchema>;
export type UpdateCategoryBudgetInput = z.infer<typeof updateCategoryBudgetSchema>;
