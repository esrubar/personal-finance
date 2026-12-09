import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../errors/errors';

// Mensajes genéricos de zod en español, para los campos que no definen el suyo
z.config(z.locales.es());

const INVALID_BODY = 'El cuerpo de la petición no es válido';

interface RequestSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}

/**
 * Mensajes de error de cada campo. Un error en la raíz es que el cuerpo no tiene la forma esperada;
 * si el cuerpo es una lista (p. ej. `create-many`), se indica la posición del elemento.
 */
const toMessages = (error: z.ZodError): string[] =>
  error.issues.map(({ path, message }) => {
    if (path.length === 0) return INVALID_BODY;
    return typeof path[0] === 'number' ? `En la posición ${path[0]}: ${message}` : message;
  });

/**
 * Valida los parámetros de ruta, la query y el cuerpo de la petición. Si algo no vale, lanza
 * `BadRequestError` (400) con los mensajes en español y no llega al controlador. Si vale,
 * `req.body` pasa a ser el resultado del esquema: con los tipos ya convertidos y sin los campos
 * que el esquema no conoce (`_id`, `auditable`...). Los parámetros y la query solo se validan (en
 * Express 5 `req.query` no se puede reasignar): el controlador sigue leyéndolos como texto.
 */
export const validate =
  (schemas: RequestSchemas) => (req: Request, _res: Response, next: NextFunction) => {
    const messages: string[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) messages.push(...toMessages(result.error));
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) messages.push(...toMessages(result.error));
    }

    if (schemas.body) {
      // Sin cuerpo JSON, Express 5 deja `req.body` sin definir
      const result = schemas.body.safeParse(req.body ?? {});
      if (result.success) req.body = result.data;
      else messages.push(...toMessages(result.error));
    }

    if (messages.length > 0) {
      throw new BadRequestError([...new Set(messages)].join('. '));
    }
    next();
  };
