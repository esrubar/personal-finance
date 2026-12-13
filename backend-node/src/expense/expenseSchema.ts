import { z } from 'zod';
import {
  dateField,
  numberField,
  objectIdField,
  optionalTextField,
  refField,
  tagIdsField,
} from '../validation/common';

const PROJECT_INVALID = 'El proyecto de ahorro no es válido';

/** Proyecto de ahorro como id; `null` o texto vacío lo quitan. */
const projectIdField = z.preprocess(
  (value) => (value === '' ? null : value),
  objectIdField('', PROJECT_INVALID).nullable(),
);

/**
 * Campos de un gasto que puede enviar el cliente (lista blanca). `_id`, `realAmount`, `incomes`,
 * `auditable` y cualquier otro campo se descartan. Que la categoría, el proyecto y los tags existan
 * y sean del usuario lo comprueba el servicio.
 */
const expenseFields = z.object({
  amount: numberField('El importe es obligatorio', 'El importe debe ser un número'),
  transactionDate: dateField('La fecha es obligatoria', 'La fecha no es válida').optional(),
  description: optionalTextField('La descripción debe ser un texto'),
  // `{ _id, name }` desde el formulario y la importación, o el id directamente
  category: refField('La categoría es obligatoria', 'La categoría no es válida'),
  // Si no se envía, al editar no cambian
  tagIds: tagIdsField.optional(),
  // El proyecto llega en `projectId` (formulario) o en `savingProject._id` (importación)
  projectId: projectIdField.optional(),
  savingProject: z
    .object({ _id: projectIdField }, { error: PROJECT_INVALID })
    .nullable()
    .optional(),
});

type ExpenseFields = Partial<z.infer<typeof expenseFields>>;

/**
 * Deja el proyecto solo en `projectId`: `undefined` si no se menciona (no cambia) y `null` si se
 * quita. `projectId` manda sobre `savingProject`.
 */
const normalizeProject = <T extends ExpenseFields>({
  savingProject,
  projectId,
  ...rest
}: T): Omit<T, 'savingProject' | 'projectId'> & { projectId?: string | null } => {
  if (projectId !== undefined) return { ...rest, projectId };
  if (savingProject !== undefined) return { ...rest, projectId: savingProject?._id ?? null };
  return rest;
};

/** Cuerpo de `POST /api/expenses`. */
export const createExpenseSchema = expenseFields.transform(normalizeProject);

/** Cuerpo de `PUT /api/expenses/:id`: los mismos campos, todos opcionales. */
export const updateExpenseSchema = expenseFields.partial().transform(normalizeProject);

/**
 * Cuerpo de `POST /api/expenses/create-many` (importación): una lista de gastos con su `tempId`, que
 * permite vincular después los ingresos importados a estos gastos.
 */
export const createExpensesSchema = z.array(
  expenseFields
    .extend({ tempId: z.string({ error: 'El tempId debe ser un texto' }).optional() })
    .transform(normalizeProject),
);

/** `/by-category/:categoryId`. */
export const categoryParams = z.object({
  categoryId: objectIdField('Falta la categoría', 'La categoría no es válida'),
});

/** `/by-description?description=`: texto que se busca (vacío, todos los gastos). */
export const descriptionQuery = z.object({
  description: z.string({ error: 'Falta el texto de búsqueda' }),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type CreateExpensesInput = z.infer<typeof createExpensesSchema>;
export type CategoryParams = z.infer<typeof categoryParams>;
export type DescriptionQuery = z.infer<typeof descriptionQuery>;
