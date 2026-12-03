import { NextFunction, Request, Response } from 'express';

/**
 * Error con código HTTP. Lanzarlo desde un service o controller hace que el middleware de
 * errores responda con ese status y `{ message }`.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/**
 * Middleware final de errores. Express 5 propaga aquí los errores de los handlers async.
 * - `HttpError` → su status y mensaje.
 * - Errores con `status`/`statusCode` 4xx (p. ej. JSON mal formado de `express.json`) → ese status.
 * - Cualquier otro → 500 con mensaje genérico (el detalle solo va al log).
 */
export const errorMiddleware = (err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }

  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return res.status(status).json({ message: (err as Error).message });
  }

  console.error(err);
  return res.status(500).json({ message: 'Error interno del servidor' });
};
