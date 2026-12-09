import { describe, expect, it } from 'vitest';
import express from 'express';
import cors from 'cors';
import request from 'supertest';
import { DEFAULT_CORS_ORIGINS, buildCorsOptions, parseCorsOrigins } from './cors';

describe('parseCorsOrigins', () => {
  it('separa los orígenes por comas y quita espacios y entradas vacías', () => {
    expect(parseCorsOrigins(' https://a.app , https://b.app,, ')).toEqual([
      'https://a.app',
      'https://b.app',
    ]);
  });

  it.each([undefined, '', ' , '])('sin orígenes (%j) usa solo los de local', (value) => {
    expect(parseCorsOrigins(value)).toEqual(DEFAULT_CORS_ORIGINS);
  });
});

describe('buildCorsOptions', () => {
  // App mínima: no depende de la `CORS_ORIGINS` del entorno en el que corren los tests
  const app = express()
    .use(cors(buildCorsOptions(['https://front.app'])))
    .get('/', (_req, res) => {
      res.sendStatus(204);
    });

  it('permite, con credenciales, un origen de la lista', async () => {
    const res = await request(app).get('/').set('Origin', 'https://front.app');

    expect(res.headers['access-control-allow-origin']).toBe('https://front.app');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('no permite un origen que no está en la lista', async () => {
    const res = await request(app).get('/').set('Origin', 'https://otro.app');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('responde al preflight de un origen permitido', async () => {
    const res = await request(app)
      .options('/')
      .set('Origin', 'https://front.app')
      .set('Access-Control-Request-Method', 'PUT');

    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-methods']).toBe('GET,POST,PUT,DELETE,OPTIONS');
  });
});
