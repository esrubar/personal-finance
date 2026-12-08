import { z } from 'zod';
import { dateField, numberField, objectIdField } from '../validation/common';

/**
 * Cuerpo para crear una aportación (lista blanca): `_id`, `auditable` y cualquier otro campo se
 * descartan. Aquí solo se rechaza un proyecto con un id mal formado; que exista y sea del usuario
 * lo comprueba el servicio dentro de la transacción.
 */
export const createSavingEntrySchema = z.object({
  projectId: objectIdField(
    'El proyecto de ahorro es obligatorio',
    'El proyecto de ahorro no es válido',
  ),
  amount: numberField('El importe es obligatorio', 'El importe debe ser un número'),
  note: z.string({ error: 'La nota debe ser un texto' }).optional(),
  // Si no se envía, el modelo pone la fecha actual
  date: dateField('La fecha es obligatoria', 'La fecha no es válida').optional(),
});

/** Cuerpo para editar una aportación: los mismos campos, todos opcionales. */
export const updateSavingEntrySchema = createSavingEntrySchema.partial();

export type CreateSavingEntryInput = z.infer<typeof createSavingEntrySchema>;
export type UpdateSavingEntryInput = z.infer<typeof updateSavingEntrySchema>;
