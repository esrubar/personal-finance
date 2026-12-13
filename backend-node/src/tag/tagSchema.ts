import { z } from 'zod';
import { objectIdField, textField } from '../validation/common';
import { TAG_COLORS } from './tag';

const MAX_NAME_LENGTH = 50;

const nameField = textField('El nombre es obligatorio', 'El nombre debe ser un texto').max(
  MAX_NAME_LENGTH,
  `El nombre no puede superar ${MAX_NAME_LENGTH} caracteres`,
);

/** Cuerpo para crear un tag. `_id`, `auditable` y otros campos se descartan. */
export const createTagSchema = z.object({
  name: nameField,
  // Opcional: al crear un tag desde el formulario de un movimiento solo se escribe el nombre
  color: z.enum(TAG_COLORS, { error: 'El color no es válido' }).optional(),
  isEnabled: z.boolean({ error: '"Activo" debe ser verdadero o falso' }).optional(),
});

/** Cuerpo para editar un tag: los mismos campos, todos opcionales. */
export const updateTagSchema = createTagSchema.partial();

/** Cuerpo de `POST /api/tags/from-category`: convierte una categoría en un tag. */
export const convertCategorySchema = z.object({
  categoryId: objectIdField('Falta la categoría', 'La categoría no es válida'),
  /** Categoría a la que pasan los movimientos. */
  targetCategoryId: objectIdField(
    'Falta la categoría de destino',
    'La categoría de destino no es válida',
  ),
  /** Nombre del tag; si ya existe uno con ese nombre, se reutiliza. */
  name: nameField,
});

export type CreateTagInput = z.infer<typeof createTagSchema>;
export type UpdateTagInput = z.infer<typeof updateTagSchema>;
export type ConvertCategoryInput = z.infer<typeof convertCategorySchema>;
