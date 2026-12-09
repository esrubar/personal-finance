import { describe, expect, it, vi } from 'vitest';
import express, { Request, Response } from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorMiddleware } from '../errors/httpError';
import { idParams, numberField, objectIdField, periodQuery, textField } from './common';
import { validate } from './validate';

const VALID_ID = '64b7f0c2a1b2c3d4e5f60718';

const bodySchema = z.object({
  name: textField('El nombre es obligatorio', 'El nombre debe ser un texto'),
  amount: numberField('El importe es obligatorio', 'El importe debe ser un número'),
  projectId: objectIdField('El proyecto es obligatorio', 'El proyecto no es válido').optional(),
  note: z.string().optional(),
});

/** App mínima: el handler devuelve lo que le llega tras la validación. */
const buildApp = () => {
  const handler = vi.fn((req: Request, res: Response) => res.json(req.body));
  const app = express();
  app.use(express.json());
  app.post('/items', validate({ body: bodySchema }), handler);
  app.put('/items/:id', validate({ params: idParams, body: bodySchema }), handler);
  app.get('/period', validate({ query: periodQuery }), handler);
  app.use(errorMiddleware);
  return { app, handler };
};

describe('validate', () => {
  it('deja pasar un cuerpo válido sin los campos que el esquema no conoce', async () => {
    const { app } = buildApp();

    const res = await request(app)
      .post('/items')
      .send({ name: '  Coche ', amount: 10, _id: VALID_ID, auditable: { createdBy: 'eve' } });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: 'Coche', amount: 10 });
  });

  it('responde 400 con el mensaje del campo y no llega al controlador', async () => {
    const { app, handler } = buildApp();

    const res = await request(app).post('/items').send({ name: 'Coche', amount: '10' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El importe debe ser un número' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('distingue un campo que falta de uno con un valor que no vale', async () => {
    const { app } = buildApp();

    const res = await request(app).post('/items').send({ name: '   ' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('El nombre es obligatorio. El importe es obligatorio');
  });

  it('rechaza un id mal formado en el cuerpo', async () => {
    const { app } = buildApp();

    const res = await request(app)
      .post('/items')
      .send({ name: 'Coche', amount: 1, projectId: '123' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('El proyecto no es válido');
  });

  it('usa mensajes en español para los campos sin mensaje propio', async () => {
    const { app } = buildApp();

    const res = await request(app).post('/items').send({ name: 'Coche', amount: 1, note: 5 });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/se esperaba/i);
  });

  it('responde 400 si no hay cuerpo o no es un objeto', async () => {
    const { app } = buildApp();

    const empty = await request(app).post('/items');
    const array = await request(app).post('/items').send([1, 2]);

    expect(empty.status).toBe(400);
    expect(empty.body.message).toBe('El nombre es obligatorio. El importe es obligatorio');
    expect(array.status).toBe(400);
    expect(array.body.message).toBe('El cuerpo de la petición no es válido');
  });

  it('rechaza un id de ruta mal formado junto con los errores del cuerpo', async () => {
    const { app, handler } = buildApp();

    const res = await request(app).put('/items/abc').send({ name: 'Coche' });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('El id no es válido. El importe es obligatorio');
    expect(handler).not.toHaveBeenCalled();
  });

  it('deja pasar un id de ruta válido', async () => {
    const { app } = buildApp();

    const res = await request(app).put(`/items/${VALID_ID}`).send({ name: 'Coche', amount: 2 });

    expect(res.status).toBe(200);
  });

  it('valida la query y no llega al controlador si no vale', async () => {
    const { app, handler } = buildApp();

    const res = await request(app).get('/period?month=13&year=abc');

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('El mes debe estar entre 1 y 12. El año no es válido');
    expect(handler).not.toHaveBeenCalled();
  });

  it('responde 400 si falta la query o un parámetro llega repetido', async () => {
    const { app } = buildApp();

    const missing = await request(app).get('/period');
    const repeated = await request(app).get('/period?month=1&month=2&year=2026');

    expect(missing.status).toBe(400);
    expect(repeated.status).toBe(400);
    expect(repeated.body.message).toBe('El mes debe estar entre 1 y 12');
  });

  it('deja pasar una query válida', async () => {
    const { app } = buildApp();

    const res = await request(app).get('/period?month=12&year=2026');

    expect(res.status).toBe(200);
  });
});
