import { z } from 'zod';
import { textField } from '../validation/common';
import { CategoryType } from './categoryDTO';

const booleanField = (invalid: string) => z.boolean({ error: invalid }).optional();

/** Cuerpo para crear una categoría. `_id`, `auditable` y otros campos se descartan. */
export const createCategorySchema = z.object({
  name: textField('El nombre es obligatorio', 'El nombre debe ser un texto'),
  // Opcional porque las categorías antiguas no tienen tipo; el formulario siempre lo envía
  type: z
    .enum(CategoryType, { error: 'El tipo debe ser "income" (ingreso) o "expense" (gasto)' })
    .optional(),
  isCalculable: booleanField('"Incluir en los cálculos" debe ser verdadero o falso'),
  isEnabled: booleanField('"Activa" debe ser verdadero o falso'),
});

/** Cuerpo para editar una categoría: los mismos campos, todos opcionales. */
export const updateCategorySchema = createCategorySchema.partial();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
