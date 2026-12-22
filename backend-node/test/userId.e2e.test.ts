import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app';
import { CategoryModel } from '../src/category/categoryModel';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { ExpenseModel } from '../src/expense/expenseModel';
import { IncomeModel } from '../src/income/incomeModel';
import { SavingEntryModel } from '../src/savingEntry/savingEntryModel';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import { TagModel } from '../src/tag/tagModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createSavingProject,
} from './helpers';

beforeAll(async () => {
  await CategoryBudgetModel.init();
  await TagModel.init();
});

/** El `userId` que llegue en el cuerpo se ignora: siempre se guarda el de la sesión. */
const forged = { userId: OTHER_USER._id.toString() };

const send = async (method: 'post' | 'put', url: string, body: object, status = 201) => {
  const res = await request(app)[method](url).set('Cookie', authCookie()).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(status);
  return res.body;
};

interface OwnedModel {
  find(): { lean(): PromiseLike<{ userId?: unknown; auditable: { createdBy: string } }[]> };
}

const expectOwned = async (model: OwnedModel, count: number) => {
  const docs = await model.find().lean();
  expect(docs).toHaveLength(count);
  for (const doc of docs) {
    expect(doc.userId).toEqual(USER._id);
    expect(doc.auditable.createdBy).toBe(USER.name);
  }
};

describe('userId de los documentos nuevos', () => {
  it('categorías, tags y proyectos de ahorro', async () => {
    await send('post', '/api/categories', { name: 'Comida', type: 'expense', ...forged });
    await send('post', '/api/tags', { name: 'Oporto', ...forged });
    await send('post', '/api/saving-projects', {
      name: 'Viaje',
      amount: 0,
      status: 'active',
      ...forged,
    });

    await expectOwned(CategoryModel, 1);
    await expectOwned(TagModel, 1);
    await expectOwned(SavingProjectModel, 1);
  });

  it('gastos e ingresos, de uno en uno y al importar', async () => {
    const category = (await createCategory())._id.toString();
    const movement = { amount: 10, transactionDate: '2026-05-01', description: 'x', ...forged };

    await send('post', '/api/expenses', { ...movement, category });
    await send('post', '/api/expenses/create-many', [{ ...movement, category: { _id: category } }]);
    await send('post', '/api/incomes', { ...movement, category });
    await send('post', '/api/incomes/create-many', [{ ...movement, category: { _id: category } }]);

    await expectOwned(ExpenseModel, 2);
    await expectOwned(IncomeModel, 2);
  });

  it('presupuestos y aportaciones, sueltos y desde el plan mensual', async () => {
    const categoryId = (await createCategory())._id.toString();
    const projectId = (await createSavingProject())._id.toString();

    await send('post', '/api/category-budgets', {
      categoryId,
      month: 1,
      year: 2026,
      budgetAmount: 50,
      ...forged,
    });
    await send('post', '/api/saving-entries', { projectId, amount: 10, ...forged });
    await send(
      'put',
      '/api/monthly-plan?month=2&year=2026',
      { budgets: [{ categoryId, amount: 300 }], savings: [{ projectId, amount: 100 }] },
      200,
    );

    await expectOwned(CategoryBudgetModel, 2);
    await expectOwned(SavingEntryModel, 2);
  });

  it('el tag que se crea al convertir una categoría', async () => {
    const source = await createCategory('Boda Lucía');
    const target = await createCategory('Bodas');

    const res = await request(app)
      .post('/api/tags/from-category')
      .set('Cookie', authCookie())
      .send({
        categoryId: source._id.toString(),
        targetCategoryId: target._id.toString(),
        name: 'Boda Lucía',
      });

    expect(res.ok).toBe(true);
    await expectOwned(TagModel, 1);
  });

  it('editar un gasto no cambia su userId', async () => {
    const category = (await createCategory())._id;
    const expense = await createExpenseDoc({ amount: 10, category });

    await send('put', `/api/expenses/${expense._id}`, { amount: 20, ...forged }, 200);

    await expectOwned(ExpenseModel, 1);
  });
});

describe('sesión sin un _id válido', () => {
  it.each([[undefined], ['no-es-un-id']])(
    'con _id %s responde 401 y no guarda nada',
    async (_id) => {
      const token = jwt.sign({ _id, name: USER.name, role: 'user' }, process.env.JWT_SECRET!);

      const res = await request(app)
        .post('/api/categories')
        .set('Cookie', `access_token=${token}`)
        .send({ name: 'Comida', type: 'expense' });

      expect(res.status).toBe(401);
      expect(await CategoryModel.countDocuments()).toBe(0);
    },
  );
});
