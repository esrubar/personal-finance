import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { CategoryModel } from '../src/category/categoryModel';
import { CategoryType } from '../src/category/categoryDTO';
import { authCookie, createCategory, createExpenseDoc } from './helpers';

describe('GET /api/overview?month=&year=', () => {
  it('devuelve las cifras del mes indicado', async () => {
    const category = await createCategory();
    // Solo cuentan los gastos de categorías de tipo gasto
    await CategoryModel.updateOne({ _id: category._id }, { type: CategoryType.EXPENSE });
    await createExpenseDoc({
      amount: 40,
      category: category._id,
      transactionDate: new Date(2026, 4, 15),
    });

    const res = await request(app)
      .get('/api/overview')
      .query({ month: 5, year: 2026 })
      .set('Cookie', authCookie());

    expect(res.status).toBe(200);
    expect(res.body.stats).toMatchObject({ expenses: 40, income: 0 });
  });

  it.each([
    ['?month=13&year=2026', 'El mes debe estar entre 1 y 12'],
    ['?month=5&year=abc', 'El año no es válido'],
    ['', 'El mes debe estar entre 1 y 12. El año no es válido'],
  ])('responde 400 con la query %j', async (query, message) => {
    const res = await request(app).get(`/api/overview${query}`).set('Cookie', authCookie());

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
  });

  it('pide sesión', async () => {
    const res = await request(app).get('/api/overview?month=5&year=2026');

    expect(res.status).toBe(401);
  });
});
