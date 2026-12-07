import { HttpError } from './httpError';

/** Los datos que envía el cliente no son válidos (400). */
export class BadRequestError extends HttpError {
  constructor(message: string) {
    super(400, message);
    this.name = 'BadRequestError';
  }
}

/** La entidad existe, pero el usuario no tiene permiso sobre ella (403). */
export class ForbiddenError extends HttpError {
  constructor(message: string) {
    super(403, message);
    this.name = 'ForbiddenError';
  }
}

/** La entidad que se pide no existe (404). */
export class NotFoundError extends HttpError {
  constructor(message: string) {
    super(404, message);
    this.name = 'NotFoundError';
  }
}

/** La operación choca con el estado actual de los datos (409), p. ej. borrar algo que está en uso. */
export class ConflictError extends HttpError {
  constructor(message: string) {
    super(409, message);
    this.name = 'ConflictError';
  }
}

/** El usuario no está autenticado o sus credenciales no son válidas (401). */
export class UnauthorizedError extends HttpError {
  constructor(message: string) {
    super(401, message);
    this.name = 'UnauthorizedError';
  }
}
