import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../app';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createSavingProject,
} from '../../test/helpers';

const get = (url: string) => request(app).get(url).set('Cookie', authCookie());

const category = new Types.ObjectId();

describe.each([
  {
    route: 'GET /api/categories/:id',
    url: (id: string) => `/api/categories/${id}`,
    create: (userName: string) => createCategory('Comida', userName),
    notFound: 'La categoría no existe',
    forbidden: 'No tienes permiso para acceder a esta categoría',
  },
  {
    route: 'GET /api/saving-projects/:id',
    url: (id: string) => `/api/saving-projects/${id}`,
    create: (userName: string) => createSavingProject(100, userName),
    notFound: 'El proyecto de ahorro no existe',
    forbidden: 'No tienes permiso para acceder a este proyecto de ahorro',
  },
  {
    route: 'GET /api/saving-projects/:id/entries',
    url: (id: string) => `/api/saving-projects/${id}/entries`,
    create: (userName: string) => createSavingProject(100, userName),
    notFound: 'El proyecto de ahorro no existe',
    forbidden: 'No tienes permiso para acceder a este proyecto de ahorro',
  },
  {
    route: 'GET /api/expenses/:id',
    url: (id: string) => `/api/expenses/${id}`,
    create: (userName: string) => createExpenseDoc({ amount: 10, category, userName }),
    notFound: 'El gasto no existe',
    forbidden: 'No tienes permiso para acceder a este gasto',
  },
  {
    route: 'GET /api/incomes/:id',
    url: (id: string) => `/api/incomes/${id}`,
    create: (userName: string) => createIncomeDoc({ amount: 10, category, userName }),
    notFound: 'El ingreso no existe',
    forbidden: 'No tienes permiso para acceder a este ingreso',
  },
])('$route', ({ url, create, notFound, forbidden }) => {
  it('devuelve la entidad propia', async () => {
    const doc = await create(USER);

    const res = await get(url(doc._id.toString()));

    expect(res.ok).toBe(true);
    expect(res.body._id ?? res.body.id).toBe(doc._id.toString());
  });

  it('responde 403 si es de otro usuario', async () => {
    const doc = await create(OTHER_USER);

    const res = await get(url(doc._id.toString()));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: forbidden });
  });

  it('responde 404 si no existe', async () => {
    const res = await get(url(new Types.ObjectId().toString()));

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: notFound });
  });
});

describe('altas masivas con una categoría vacía', () => {
  // Los services escriben el error en el log antes de relanzarlo
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it.each([
    { url: '/api/expenses/create-many', label: 'gasto' },
    { url: '/api/incomes/create-many', label: 'ingreso' },
  ])('POST $url responde 400 con la posición y no guarda nada', async ({ url, label }) => {
    const res = await request(app)
      .post(url)
      .set('Cookie', authCookie())
      .send([
        { amount: 10, category: { _id: category.toString() } },
        { amount: 20, category: { _id: '' } },
      ]);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain(`El ${label} en la posición 1`);
    expect(await ExpenseModel.countDocuments()).toBe(0);
    expect(await IncomeModel.countDocuments()).toBe(0);
  });
});
