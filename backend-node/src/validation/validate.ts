import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { BadRequestError } from '../errors/errors';

// Mensajes genéricos de zod en español, para los campos que no definen el suyo
z.config(z.locales.es());

const INVALID_BODY = 'El cuerpo de la petición no es válido';

interface RequestSchemas {
  body?: z.ZodType;
  params?: z.ZodType;
}

/** Mensajes de error sin repetir; un error en la raíz es que el cuerpo no es un objeto. */
const toMessages = (error: z.ZodError): string[] =>
  error.issues.map((issue) => (issue.path.length === 0 ? INVALID_BODY : issue.message));

/**
 * Valida los parámetros de ruta y el cuerpo de la petición. Si algo no vale, lanza
 * `BadRequestError` (400) con los mensajes en español y no llega al controlador. Si vale,
 * `req.body` pasa a ser el resultado del esquema: con los tipos ya convertidos y sin los campos
 * que el esquema no conoce (`_id`, `auditable`...).
 */
export const validate =
  (schemas: RequestSchemas) => (req: Request, _res: Response, next: NextFunction) => {
    const messages: string[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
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
