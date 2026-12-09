import { z } from 'zod';
import { numberField, objectIdField } from '../validation/common';
import { roundToCents } from '../savingProject/projectBalance';

const INVALID_PLAN = 'El plan no es válido';
const INVALID_AMOUNT = 'Los importes del plan tienen que ser números mayores o iguales que 0';

const amountField = numberField(INVALID_AMOUNT, INVALID_AMOUNT)
  .min(0, INVALID_AMOUNT)
  .transform(roundToCents);

/** Comprueba que no se repitan ids en una lista de líneas del plan. */
const uniqueIds = (ids: string[]) => new Set(ids).size === ids.length;

/** Presupuestos del mes por categoría; si no se envían, ninguno. */
const budgetLines = z
  .array(
    z.object({
      categoryId: objectIdField('La categoría es obligatoria', 'La categoría no es válida'),
      amount: amountField,
    }),
    { error: INVALID_PLAN },
  )
  .refine(
    (lines) => uniqueIds(lines.map((l) => l.categoryId)),
    'Hay categorías repetidas en el plan',
  )
  .default([]);

/** Aportaciones del mes por proyecto de ahorro; si no se envían, ninguna. */
const savingLines = z
  .array(
    z.object({
      projectId: objectIdField(
        'El proyecto de ahorro es obligatorio',
        'El proyecto de ahorro no es válido',
      ),
      amount: amountField,
    }),
    { error: INVALID_PLAN },
  )
  .refine((lines) => uniqueIds(lines.map((l) => l.projectId)), 'Hay proyectos repetidos en el plan')
  .default([]);

/**
 * Cuerpo de `PUT /api/monthly-plan?month=&year=`: el plan completo del mes. Que las categorías y los
 * proyectos sean del usuario lo comprueba el service.
 */
export const saveMonthPlanSchema = z.object(
  { budgets: budgetLines, savings: savingLines },
  { error: INVALID_PLAN },
);

export type SaveMonthPlanInput = z.infer<typeof saveMonthPlanSchema>;
