import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { errorMiddleware, HttpError } from './httpError';
import app from '../../app';
import { authCookie } from '../../../test/helpers';

const buildApp = (error: unknown) => {
  const testApp = express();
  testApp.get('/boom', async () => {
    throw error;
  });
  testApp.use(errorMiddleware);
  return testApp;
};

describe('errorMiddleware', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('responde con el status y mensaje de un HttpError lanzado en un handler async', async () => {
    const res = await request(buildApp(new HttpError(400, 'Parámetro no válido'))).get('/boom');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'Parámetro no válido' });
  });

  it('respeta el status 4xx de errores de terceros', async () => {
    const error = Object.assign(new Error('No encontrado'), { status: 404 });

    const res = await request(buildApp(error)).get('/boom');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'No encontrado' });
  });

  it('responde 500 genérico sin filtrar el detalle de errores inesperados', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(buildApp(new Error('detalle interno'))).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Error interno del servidor' });
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('está registrado en la app: un JSON mal formado devuelve 400 en JSON', async () => {
    const res = await request(app)
      .post('/api/expenses')
      .set('Cookie', authCookie())
      .set('Content-Type', 'application/json')
      .send('{ esto no es json');

    expect(res.status).toBe(400);
    expect(res.body.message).toEqual(expect.any(String));
  });
});
