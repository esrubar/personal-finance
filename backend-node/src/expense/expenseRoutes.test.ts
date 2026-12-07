import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app';
import { ExpenseModel } from './expenseModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createSavingProject,
} from '../../test/helpers';

describe('/api/expenses', () => {
  it('exige autenticación', async () => {
    const res = await request(app).get('/api/expenses');

    expect(res.status).toBe(401);
  });

  it('POST crea un gasto auditado con el usuario de la sesión', async () => {
    const category = await createCategory();

    const res = await request(app)
      .post('/api/expenses')
      .set('Cookie', authCookie(USER))
      .send({ amount: 12.5, category: category._id, transactionDate: new Date() });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ amount: 12.5, realAmount: 12.5 });
    expect(res.body.auditable.createdBy).toBe(USER);
  });

  it('GET lista solo los gastos del usuario', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, userName: USER });
    await createExpenseDoc({ amount: 99, category: category._id, userName: OTHER_USER });

    const res = await request(app).get('/api/expenses').set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].amount).toBe(10);
  });

  it('GET aplica los filtros de la query y devuelve meta, summary y range', async () => {
    const food = await createCategory('Comida');
    const transport = await createCategory('Transporte');
    await createExpenseDoc({ amount: 10, category: food._id });
    await createExpenseDoc({ amount: 20, category: transport._id });

    const res = await request(app)
      .get(`/api/expenses?category=${transport._id}&limit=5`)
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body.data.map((e: { amount: number }) => e.amount)).toEqual([20]);
    expect(res.body.meta).toEqual({ page: 1, limit: 5, total: 1, totalPages: 1 });
    expect(res.body.summary).toEqual({ periodTotal: 30, filteredTotal: 20, projectTotal: 0 });
    expect(res.body.range).toEqual({ from: expect.any(String), to: expect.any(String) });
  });

  it('GET responde 400 con un parámetro no válido', async () => {
    const res = await request(app)
      .get('/api/expenses?category=no-es-un-id')
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/no-es-un-id/);
  });

  it('editar un gasto con los datos del listado conserva categoría y proyecto', async () => {
    const category = await createCategory();
    const project = await createSavingProject();
    const expense = await createExpenseDoc({
      amount: 10,
      category: category._id,
      projectId: project._id,
    });
    const list = await request(app).get('/api/expenses').set('Cookie', authCookie(USER));
    const listed = list.body.data[0];

    // Lo mismo que envía ExpenseForm: el gasto del listado más los campos del formulario
    const res = await request(app)
      .put(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(USER))
      .send({
        ...listed,
        description: 'Editado',
        category: { _id: listed.category._id, name: '' },
        projectId: listed.savingProject._id,
      });

    expect(res.status).toBe(200);
    const stored = await ExpenseModel.findById(expense._id);
    expect(stored?.description).toBe('Editado');
    expect(stored?.category.toString()).toBe(category._id.toString());
    expect(stored?.projectId?.toString()).toBe(project._id.toString());
  });

  it('PUT actualiza el gasto', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });

    const res = await request(app)
      .put(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(USER))
      .send({ description: 'Editado' });

    expect(res.status).toBe(200);
    expect((await ExpenseModel.findById(expense._id))?.description).toBe('Editado');
  });

  it('DELETE borra el gasto propio', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });

    const res = await request(app)
      .delete(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(204);
    expect(await ExpenseModel.countDocuments()).toBe(0);
  });

  it('PUT no permite editar gastos de otro usuario', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });

    const res = await request(app)
      .put(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(OTHER_USER))
      .send({ amount: 1 });

    expect(res.status).toBe(403);
    expect((await ExpenseModel.findById(expense._id))?.amount).toBe(10);
  });

  it('DELETE no permite borrar gastos de otro usuario', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });

    const res = await request(app)
      .delete(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(OTHER_USER));

    expect(res.status).toBe(403);
    expect(await ExpenseModel.countDocuments()).toBe(1);
  });

  it('GET /:id devuelve el gasto', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });

    const res = await request(app)
      .get(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(USER));

    expect(res.body).toMatchObject({ amount: 10 });
  });

  it('GET /:id no devuelve gastos de otro usuario', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });

    const res = await request(app)
      .get(`/api/expenses/${expense._id}`)
      .set('Cookie', authCookie(OTHER_USER));

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body).not.toHaveProperty('amount');
  });

  it('GET /byDescription responde 400 si la búsqueda es demasiado larga', async () => {
    const res = await request(app)
      .get(`/api/expenses/byDescription/${'a'.repeat(101)}`)
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('100 caracteres');
  });

  it('GET /byDescription busca literalmente un texto con caracteres especiales', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, description: 'Cena' });
    await createExpenseDoc({ amount: 20, category: category._id, description: 'Pago .* raro' });

    const res = await request(app)
      .get(`/api/expenses/byDescription/${encodeURIComponent('.*')}`)
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body.map((e: { description: string }) => e.description)).toEqual(['Pago .* raro']);
  });
});
