import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../app';
import { IncomeModel } from './incomeModel';
import { ExpenseModel } from '../expense/expenseModel';
import {
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  OTHER_USER,
  USER,
} from '../../test/helpers';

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

describe('validación de /api/incomes', () => {
  const cookie = () => authCookie(USER);

  /** Lo que envía IncomeForm al crear un ingreso. */
  const formBody = async () => ({
    amount: 25,
    category: { _id: (await createCategory())._id.toString(), name: '' },
    transactionDate: new Date().toISOString(),
    description: 'Bizum',
    linkedExpenseId: null,
  });

  it('POST ignora _id, auditable y otros campos', async () => {
    const _id = new Types.ObjectId().toString();

    const res = await request(app)
      .post('/api/incomes')
      .set('Cookie', cookie())
      .send({
        ...(await formBody()),
        _id,
        extra: 'x',
        auditable: { createdBy: OTHER_USER.name, updatedBy: OTHER_USER.name },
        'auditable.createdBy': OTHER_USER.name,
      });

    expect(res.status).toBe(201);
    expect(res.body._id).not.toBe(_id);
    const stored = await IncomeModel.findById(res.body._id).lean();
    expect(stored).toMatchObject({ amount: 25, description: 'Bizum', linkedExpenseId: null });
    expect(stored?.auditable).toMatchObject({ createdBy: USER.name, updatedBy: USER.name });
    expect(stored).not.toHaveProperty('extra');
  });

  it('POST acepta la categoría como id y vincula el gasto', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 100, category: category._id });

    const res = await request(app)
      .post('/api/incomes')
      .set('Cookie', cookie())
      .send({ amount: 30, category: category._id, linkedExpenseId: expense._id });

    expect(res.status).toBe(201);
    expect(res.body.linkedExpenseId).toBe(expense._id.toString());
    expect((await ExpenseModel.findById(expense._id).lean())?.realAmount).toBe(70);
  });

  it.each([
    [
      { amount: undefined, category: undefined },
      'El importe es obligatorio. La categoría es obligatoria',
    ],
    [{ amount: '25' }, 'El importe debe ser un número'],
    [{ category: { _id: '' } }, 'La categoría no es válida'],
    [{ category: 'no-es-un-id' }, 'La categoría no es válida'],
    [{ linkedExpenseId: 'no-es-un-id' }, 'El gasto vinculado no es válido'],
    [{ linkedExpenseId: { $ne: null } }, 'El gasto vinculado no es válido'],
    [{ transactionDate: 'ayer' }, 'La fecha no es válida'],
    [{ description: 5 }, 'La descripción debe ser un texto'],
  ])('POST responde 400 con %j y no guarda nada', async (change, message) => {
    const res = await request(app)
      .post('/api/incomes')
      .set('Cookie', cookie())
      .send({ ...(await formBody()), ...change });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await IncomeModel.countDocuments()).toBe(0);
  });

  it('PUT solo cambia los campos permitidos y quita el vínculo con texto vacío', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 100, category: category._id });
    const income = await createIncomeDoc({
      amount: 10,
      category: category._id,
      linkedExpenseId: expense._id,
    });

    // Como IncomeForm al editar: el ingreso completo con los cambios encima
    const res = await request(app)
      .put(`/api/incomes/${income._id}`)
      .set('Cookie', cookie())
      .send({
        _id: new Types.ObjectId().toString(),
        category: { _id: category._id.toString(), name: 'Comida' },
        description: 'Editado',
        linkedExpenseId: '',
        extra: 'x',
        auditable: { createdBy: OTHER_USER.name },
      });

    expect(res.status).toBe(200);
    const stored = await IncomeModel.findById(income._id).lean();
    expect(stored).toMatchObject({ description: 'Editado', linkedExpenseId: null });
    expect(stored?.auditable.createdBy).toBe(USER.name);
    expect(stored).not.toHaveProperty('extra');
  });

  it.each([
    [{ amount: 'mucho' }, 'El importe debe ser un número'],
    [{ linkedExpenseId: '123' }, 'El gasto vinculado no es válido'],
    [{ category: '' }, 'La categoría no es válida'],
  ])('PUT responde 400 con %j y no cambia nada', async (body, message) => {
    const category = await createCategory();
    const income = await createIncomeDoc({ amount: 10, category: category._id });
    const before = await IncomeModel.findById(income._id).lean();

    const res = await request(app)
      .put(`/api/incomes/${income._id}`)
      .set('Cookie', cookie())
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
    expect(await IncomeModel.findById(income._id).lean()).toEqual(before);
  });

  describe('POST /create-many', () => {
    it('guarda los ingresos, vincula por tempId e ignora _id y auditable', async () => {
      const category = (await createCategory())._id.toString();
      const expense = await createExpenseDoc({
        amount: 100,
        category: new Types.ObjectId(),
        tempId: 'tmp-1',
      });
      const existing = await createIncomeDoc({
        amount: 50,
        category: new Types.ObjectId(),
        user: OTHER_USER,
      });

      const res = await request(app)
        .post('/api/incomes/create-many')
        .set('Cookie', cookie())
        .send([
          {
            _id: existing._id.toString(),
            amount: 10,
            category: { _id: category, name: '' },
            linkedExpenseId: 'tmp-1',
            auditable: { createdBy: OTHER_USER.name },
          },
          { amount: 20, category, linkedExpenseId: 'no-existe' },
        ]);

      expect(res.status).toBe(201);
      const stored = await IncomeModel.find({ 'auditable.createdBy': USER.name })
        .sort({ amount: 1 })
        .lean();
      expect(stored.map((i) => i.linkedExpenseId?.toString() ?? null)).toEqual([
        expense._id.toString(),
        null,
      ]);
      expect(await IncomeModel.findById(existing._id).lean()).toMatchObject({ amount: 50 });
    });

    it.each([
      [[{ amount: 10 }], 'En la posición 0: La categoría es obligatoria'],
      [
        [{ amount: 'x', category: new Types.ObjectId() }],
        'En la posición 0: El importe debe ser un número',
      ],
      [{ amount: 10 }, 'El cuerpo de la petición no es válido'],
      [
        [
          { amount: 10, category: new Types.ObjectId() },
          { amount: 10, category: new Types.ObjectId(), linkedExpenseId: 5 },
        ],
        'En la posición 1: El gasto vinculado debe ser un texto',
      ],
    ])('responde 400 con %j y no guarda nada', async (body, message) => {
      const res = await request(app)
        .post('/api/incomes/create-many')
        .set('Cookie', cookie())
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message });
      expect(await IncomeModel.countDocuments()).toBe(0);
    });
  });

  it.each([
    ['get', '/api/incomes/abc'],
    ['put', '/api/incomes/abc'],
    ['delete', '/api/incomes/abc'],
  ] as const)('%s %s responde 400 si el id no es válido', async (method, url) => {
    const res = await request(app)[method](url).set('Cookie', cookie()).send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El id no es válido' });
  });
});
