import { z } from 'zod';
import { numberField, textField } from '../validation/common';

export const SAVING_PROJECT_STATUSES = ['active', 'completed', 'paused'] as const;

/** Cuerpo para crear un proyecto de ahorro. `_id`, `auditable` y otros campos se descartan. */
export const createSavingProjectSchema = z.object({
  name: textField('El nombre es obligatorio', 'El nombre debe ser un texto'),
  // Saldo del proyecto; puede ser negativo si los gastos asociados superan lo ahorrado
  amount: numberField('El saldo es obligatorio', 'El saldo debe ser un número'),
  // `null` al vaciar el campo en el formulario: el proyecto se queda sin objetivo
  goal: z
    .number({ error: 'El objetivo debe ser un número' })
    .min(0, 'El objetivo no puede ser negativo')
    .nullable()
    .optional(),
  status: z.enum(SAVING_PROJECT_STATUSES, {
    error: 'El estado debe ser "active" (activo), "completed" (completado) o "paused" (pausado)',
  }),
});

/** Cuerpo para editar un proyecto de ahorro: los mismos campos, todos opcionales. */
export const updateSavingProjectSchema = createSavingProjectSchema.partial();

export type CreateSavingProjectInput = z.infer<typeof createSavingProjectSchema>;
export type UpdateSavingProjectInput = z.infer<typeof updateSavingProjectSchema>;
