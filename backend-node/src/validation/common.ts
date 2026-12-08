import { z } from 'zod';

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

/** Fecha como texto que entiende `Date` (p. ej. ISO 8601, como la envía `JSON.stringify`). */
export const dateField = (required: string, invalid: string) =>
  z
    .string({ error: fieldError(required, invalid) })
    .refine((value) => !Number.isNaN(Date.parse(value)), invalid)
    .transform((value) => new Date(value));

/** Parámetros de las rutas `/:id`. */
export const idParams = z.object({
  id: objectIdField('Falta el id', 'El id no es válido'),
});

export type IdParams = z.infer<typeof idParams>;
