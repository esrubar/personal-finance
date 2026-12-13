import { z } from 'zod';
import { parseCalendarDay, toCalendarDay } from '../utils/dateUtils';

/**
 * Mensaje de error de un campo: `required` si no se envía y `invalid` si se envía con un valor
 * que no vale (tipo equivocado, formato...).
 */
export const fieldError =
  (required: string, invalid: string) =>
  (issue: { input?: unknown }): string =>
    issue.input === undefined ? required : invalid;

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** Id de MongoDB como texto de 24 caracteres hexadecimales. */
export const objectIdField = (required: string, invalid: string) =>
  z.string({ error: fieldError(required, invalid) }).regex(OBJECT_ID, invalid);

/** Número finito (no texto, `NaN` ni infinito). */
export const numberField = (required: string, invalid: string) =>
  z.number({ error: fieldError(required, invalid) });

/** Texto obligatorio: se recortan los espacios y no puede quedar vacío. */
export const textField = (required: string, invalid: string) =>
  z
    .string({ error: fieldError(required, invalid) })
    .trim()
    .min(1, required);

/**
 * Fecha de un movimiento, guardada como día de calendario (00:00 UTC). Llega como `AAAA-MM-DD`;
 * también se acepta un instante con hora (ISO 8601, como lo envía `JSON.stringify`), que se
 * convierte al día en el que cae en la zona horaria de la app.
 */
export const dateField = (required: string, invalid: string) =>
  z.string({ error: fieldError(required, invalid) }).transform((value, ctx) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? parseCalendarDay(value)
      : Number.isNaN(Date.parse(value))
        ? null
        : toCalendarDay(new Date(value));
    if (!day) {
      ctx.addIssue({ code: 'custom', message: invalid });
      return z.NEVER;
    }
    return day;
  });

/**
 * Referencia a otra entidad que puede llegar como id o como objeto con `_id` (p. ej. la categoría
 * `{ _id, name }` que envían los formularios). Devuelve siempre el id.
 */
export const refField = (required: string, invalid: string) =>
  z.preprocess(
    (value) => (value && typeof value === 'object' && '_id' in value ? value._id : value),
    objectIdField(required, invalid),
  );

/** Texto opcional; `null` (campo vacío) también vale. */
export const optionalTextField = (invalid: string) =>
  z.string({ error: invalid }).nullable().optional();

/** Tags de un movimiento: lista de ids, sin repetidos. Una lista vacía los quita todos. */
export const tagIdsField = z
  .array(objectIdField('El tag no es válido', 'El tag no es válido'), {
    error: 'Los tags deben ser una lista',
  })
  .transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))]);

/** Mes (1-12) y año de la query `?month=&year=`, que llegan como texto. */
export const periodQuery = z.object({
  month: z.coerce
    .number({ error: 'El mes debe estar entre 1 y 12' })
    .int('El mes debe estar entre 1 y 12')
    .min(1, 'El mes debe estar entre 1 y 12')
    .max(12, 'El mes debe estar entre 1 y 12'),
  year: z.coerce
    .number({ error: 'El año no es válido' })
    .int('El año no es válido')
    .min(1900, 'El año no es válido')
    .max(9999, 'El año no es válido'),
});

export type PeriodQuery = z.infer<typeof periodQuery>;

/** Parámetros de las rutas `/:id`. */
export const idParams = z.object({
  id: objectIdField('Falta el id', 'El id no es válido'),
});

export type IdParams = z.infer<typeof idParams>;
