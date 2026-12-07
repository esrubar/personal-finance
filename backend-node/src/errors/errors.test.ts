import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from './errors';
import { errorMiddleware, HttpError } from './httpError';

describe.each([
  { ErrorClass: BadRequestError, name: 'BadRequestError', status: 400 },
  { ErrorClass: UnauthorizedError, name: 'UnauthorizedError', status: 401 },
  { ErrorClass: ForbiddenError, name: 'ForbiddenError', status: 403 },
  { ErrorClass: NotFoundError, name: 'NotFoundError', status: 404 },
  { ErrorClass: ConflictError, name: 'ConflictError', status: 409 },
])('$name', ({ ErrorClass, name, status }) => {
  it('es un HttpError con su nombre, status y mensaje', () => {
    const error = new ErrorClass('Mensaje de prueba');

    expect(error).toBeInstanceOf(ErrorClass);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ name, status, message: 'Mensaje de prueba' });
  });

  it(`errorMiddleware responde ${status} con el mensaje`, async () => {
    const app = express();
    app.get('/boom', async () => {
      throw new ErrorClass('Mensaje de prueba');
    });
    app.use(errorMiddleware);

    const res = await request(app).get('/boom');

    expect(res.status).toBe(status);
    expect(res.body).toEqual({ message: 'Mensaje de prueba' });
  });
});
