import { z } from 'zod';
import {
  dateField,
  numberField,
  objectIdField,
  optionalTextField,
  refField,
  tagIdsField,
} from '../validation/common';

/** Gasto vinculado como id; `null` o texto vacío quitan el vínculo. */
const linkedExpenseIdField = z.preprocess(
  (value) => (value === '' ? null : value),
  objectIdField('', 'El gasto vinculado no es válido').nullable(),
);

/**
 * Campos de un ingreso que puede enviar el cliente (lista blanca). `_id`, `auditable` y cualquier
 * otro campo se descartan. Que la categoría, el gasto vinculado y los tags existan y sean del
 * usuario lo comprueba el service.
 */
const incomeFields = z.object({
  amount: numberField('El importe es obligatorio', 'El importe debe ser un número'),
  transactionDate: dateField('La fecha es obligatoria', 'La fecha no es válida').optional(),
  description: optionalTextField('La descripción debe ser un texto'),
  category: refField('La categoría es obligatoria', 'La categoría no es válida'),
  // Si no se envía, al editar no cambian
  tagIds: tagIdsField.optional(),
  linkedExpenseId: linkedExpenseIdField.optional(),
});

export const createIncomeSchema = incomeFields;
export const updateIncomeSchema = incomeFields.partial();

/**
 * Alta en bloque (importación). `linkedExpenseId` puede ser el id de un gasto o el `tempId` de uno
 * importado en la misma operación; si no se encuentra, el ingreso queda sin vincular.
 */
export const createIncomesSchema = z.array(
  incomeFields.extend({
    linkedExpenseId: z
      .string({ error: 'El gasto vinculado debe ser un texto' })
      .nullable()
      .optional(),
  }),
);

export type CreateIncomeInput = z.infer<typeof createIncomeSchema>;
export type UpdateIncomeInput = z.infer<typeof updateIncomeSchema>;
export type CreateIncomesInput = z.infer<typeof createIncomesSchema>;
