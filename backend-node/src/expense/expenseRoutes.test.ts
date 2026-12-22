import { describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../app';
import { Types } from 'mongoose';
import { ExpenseModel } from './expenseModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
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
    expect(res.body.auditable.createdBy).toBe(USER.name);
  });

  it('GET lista solo los gastos del usuario', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, user: USER });
    await createExpenseDoc({ amount: 99, category: category._id, user: OTHER_USER });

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

  it('GET /by-description responde 400 si la búsqueda es demasiado larga', async () => {
    const res = await request(app)
      .get('/api/expenses/by-description')
      .query({ description: 'a'.repeat(101) })
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('100 caracteres');
  });

  it('GET /by-description busca literalmente un texto con caracteres especiales', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, description: 'Cena' });
    await createExpenseDoc({ amount: 20, category: category._id, description: 'Pago .* raro' });

    const res = await request(app)
      .get('/api/expenses/by-description')
      .query({ description: '.*' })
      .set('Cookie', authCookie(USER));

    expect(res.status).toBe(200);
    expect(res.body.map((e: { description: string }) => e.description)).toEqual(['Pago .* raro']);
  });
});

describe('validación de /api/expenses', () => {
  const cookie = () => authCookie(USER);

  /** Lo que envía ExpenseForm al crear un gasto. */
  const formBody = async () => ({
    amount: 25,
    category: { _id: (await createCategory())._id.toString(), name: '' },
    transactionDate: new Date().toISOString(),
    description: 'Cena',
    projectId: null,
  });

  it('POST ignora _id, realAmount, incomes, auditable y otros campos', async () => {
    const _id = new Types.ObjectId().toString();

    const res = await request(app)
      .post('/api/expenses')
      .set('Cookie', cookie())
      .send({
        ...(await formBody()),
        _id,
        realAmount: 999,
        incomes: [{ amount: 5 }],
        extra: 'x',
        auditable: { createdBy: OTHER_USER.name, updatedBy: OTHER_USER.name },
        'auditable.createdBy': OTHER_USER.name,
      });

    expect(res.status).toBe(201);
    expect(res.body._id).not.toBe(_id);
    const stored = await ExpenseModel.findById(res.body._id).lean();
    expect(stored).toMatchObject({ amount: 25, realAmount: 25, description: 'Cena' });
    expect(stored?.auditable).toMatchObject({ createdBy: USER.name, updatedBy: USER.name });
    expect(stored).not.toHaveProperty('incomes');
    expect(stored).not.toHaveProperty('extra');
  });

  it('POST acepta la categoría como id y el proyecto en savingProject', async () => {
    const category = await createCategory();
    const project = await createSavingProject(100);

    const res = await request(app)
      .post('/api/expenses')
      .set('Cookie', cookie())
      .send({ amount: 30, category: category._id, savingProject: { _id: project._id } });

    expect(res.status).toBe(201);
    expect(res.body.projectId).toBe(project._id.toString());
    expect((await SavingProjectModel.findById(project._id).lean())?.amount).toBe(70);
  });

  it.each([
    [
      { amount: undefined, category: undefined },
      'El importe es obligatorio. La categoría es obligatoria',
    ],
    [{ amount: '25' }, 'El importe debe ser un número'],
    [{ category: { _id: '' } }, 'La categoría no es válida'],
    [{ category: 'no-es-un-id' }, 'La categoría no es válida'],
    [{ category: { _id: { $ne: null } } }, 'La categoría no es válida'],
    [{ projectId: 'abc' }, 'El proyecto de ahorro no es válido'],
    [{ savingProject: { _id: 'abc' } }, 'El proyecto de ahorro no es válido'],
    [{ transactionDate: 'ayer' }, 'La fecha no es válida'],
    [{ description: 5 }, 'La descripción debe ser un texto'],
  ])('POST responde 400 con %j y no guarda nada', async (change, message) => {
    const res = await request(app)
      .post('/api/expenses')
      .set('Cookie', cookie())
      .send({ ...(await formBody()), ...change });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await ExpenseModel.countDocuments()).toBe(0);
  });

  it('PUT solo cambia los campos permitidos: ignora tempId, realAmount y auditable', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id, tempId: 'tmp-1' });

    const res = await request(app)
      .put(`/api/expenses/${expense._id}`)
      .set('Cookie', cookie())
      .send({
        description: 'Editado',
        tempId: 'otro',
        realAmount: 999,
        extra: 'x',
        auditable: { createdBy: OTHER_USER.name },
      });

    expect(res.status).toBe(200);
    const stored = await ExpenseModel.findById(expense._id).lean();
    expect(stored).toMatchObject({ description: 'Editado', tempId: 'tmp-1', realAmount: 10 });
    expect(stored?.auditable.createdBy).toBe(USER.name);
    expect(stored).not.toHaveProperty('extra');
  });

  it.each([
    [{ amount: 'mucho' }, 'El importe debe ser un número'],
    [{ projectId: '123' }, 'El proyecto de ahorro no es válido'],
    [{ category: '' }, 'La categoría no es válida'],
  ])('PUT responde 400 con %j y no cambia nada', async (body, message) => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 10, category: category._id });
    const before = await ExpenseModel.findById(expense._id).lean();

    const res = await request(app)
      .put(`/api/expenses/${expense._id}`)
      .set('Cookie', cookie())
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await ExpenseModel.findById(expense._id).lean()).toEqual(before);
  });

  describe('POST /create-many', () => {
    it('guarda los gastos con su tempId e ignora _id y auditable', async () => {
      const category = (await createCategory())._id.toString();
      const existing = await createExpenseDoc({
        amount: 50,
        category: new Types.ObjectId(),
        user: OTHER_USER,
      });

      const res = await request(app)
        .post('/api/expenses/create-many')
        .set('Cookie', cookie())
        .send([
          {
            _id: existing._id.toString(),
            amount: 10,
            category: { _id: category, name: '' },
            tempId: 'tmp-1',
            auditable: { createdBy: OTHER_USER.name },
          },
        ]);

      expect(res.status).toBe(201);
      expect(await ExpenseModel.countDocuments()).toBe(2);
      expect(await ExpenseModel.findById(existing._id).lean()).toMatchObject({ amount: 50 });
      const created = await ExpenseModel.findOne({ tempId: 'tmp-1' }).lean();
      expect(created?.auditable.createdBy).toBe(USER.name);
    });

    it.each([
      [[{ amount: 10 }], 'En la posición 0: La categoría es obligatoria'],
      [
        [{ amount: 'diez', category: new Types.ObjectId().toString() }],
        'En la posición 0: El importe debe ser un número',
      ],
      [{ amount: 10 }, 'El cuerpo de la petición no es válido'],
    ])('responde 400 con %j y no guarda nada', async (body, message) => {
      const res = await request(app)
        .post('/api/expenses/create-many')
        .set('Cookie', cookie())
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message });
      expect(await ExpenseModel.countDocuments()).toBe(0);
    });

    it('señala la posición del gasto que no vale', async () => {
      const category = (await createCategory())._id.toString();

      const res = await request(app)
        .post('/api/expenses/create-many')
        .set('Cookie', cookie())
        .send([
          { amount: 10, category },
          { amount: 20, category, savingProject: { _id: 'x' } },
        ]);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: 'En la posición 1: El proyecto de ahorro no es válido' });
      expect(await ExpenseModel.countDocuments()).toBe(0);
    });
  });

  it.each([
    ['get', '/api/expenses/abc', 'El id no es válido'],
    ['put', '/api/expenses/abc', 'El id no es válido'],
    ['delete', '/api/expenses/abc', 'El id no es válido'],
    ['get', '/api/expenses/by-category/abc', 'La categoría no es válida'],
    ['get', '/api/expenses/monthly-totals?month=13&year=2026', 'El mes debe estar entre 1 y 12'],
    ['get', '/api/expenses/monthly-totals?month=1&year=abc', 'El año no es válido'],
    ['get', '/api/expenses/by-description', 'Falta el texto de búsqueda'],
  ] as const)('%s %s responde 400', async (method, url, message) => {
    const res = await request(app)[method](url).set('Cookie', cookie()).send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
  });
});
