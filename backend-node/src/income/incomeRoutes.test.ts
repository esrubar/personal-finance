import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app';
import { authCookie, createCategory, createIncomeDoc, USER } from '../../test/helpers';

describe('GET /api/incomes', () => {
  it('responde 401 sin sesión', async () => {
    const res = await request(app).get('/api/incomes');

    expect(res.status).toBe(401);
  });

  it('devuelve data, meta, summary y range aplicando la query', async () => {
    const category = await createCategory('Nómina');
    await createIncomeDoc({ amount: 2000, category: category._id, description: 'Nómina' });
    await createIncomeDoc({ amount: 15, category: category._id, description: 'Bizum' });

    const res = await request(app)
      .get('/api/incomes?q=bizum&limit=5')
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ amount: 15, category: { name: 'Nómina' } });
    expect(res.body.meta).toEqual({ page: 1, limit: 5, total: 1, totalPages: 1 });
    expect(res.body.summary).toEqual({ periodTotal: 2015, filteredTotal: 15 });
    expect(res.body.range).toEqual({ from: expect.any(String), to: expect.any(String) });
  });

  it('responde 400 con un parámetro no válido', async () => {
    const res = await request(app).get('/api/incomes?from=ayer').set('Cookie', authCookie(USER));

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/"from"/);
  });
});
