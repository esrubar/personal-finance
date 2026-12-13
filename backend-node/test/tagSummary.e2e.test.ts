import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { ExpenseModel } from '../src/expense/expenseModel';
import { CategoryModel } from '../src/category/categoryModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createSavingProject,
  createTag,
  day,
} from './helpers';

const getSummary = (id: Types.ObjectId | string) =>
  request(app).get(`/api/tags/${id}/summary`).set('Cookie', authCookie(USER));

describe('GET /api/tags/:id/summary', () => {
  it('suma los movimientos del tag de cualquier fecha y los desglosa por categoría', async () => {
    const tag = await createTag('Oporto');
    const other = await createTag('Lisboa');
    const [travel, food] = [await createCategory('Viajes'), await createCategory('Comida')];
    const tagIds = [tag._id];
    await createExpenseDoc({
      amount: 100.1,
      category: travel._id,
      tagIds,
      transactionDate: day('2025-12-30'),
      description: 'Hotel',
    });
    await createExpenseDoc({
      amount: 50.2,
      category: travel._id,
      tagIds,
      transactionDate: day('2026-01-02'),
      description: 'Tren',
    });
    await createExpenseDoc({
      amount: 20,
      category: food._id,
      tagIds: [tag._id, other._id],
      transactionDate: day('2026-01-01'),
      description: 'Cena',
    });
    await createExpenseDoc({ amount: 999, category: food._id, tagIds: [other._id] });
    await createExpenseDoc({ amount: 999, category: food._id });
    await createExpenseDoc({ amount: 999, category: food._id, tagIds, userName: OTHER_USER });

    const res = await getSummary(tag._id);

    expect(res.status).toBe(200);
    expect(res.body.tag).toMatchObject({ name: 'Oporto', color: 'blue' });
    expect(res.body.tag).not.toHaveProperty('nameKey');
    expect(res.body.totals).toEqual({ expenses: 170.3, incomes: 0, fromProjects: 0 });
    expect(res.body.byCategory).toEqual([
      { category: { _id: String(travel._id), name: 'Viajes' }, expenses: 150.3, incomes: 0 },
      { category: { _id: String(food._id), name: 'Comida' }, expenses: 20, incomes: 0 },
    ]);
    expect(res.body.movements.map((m: { description: string }) => m.description)).toEqual([
      'Tren',
      'Cena',
      'Hotel',
    ]);
  });

  it('cuenta el gasto real y no suma otra vez el ingreso ya descontado', async () => {
    const tag = await createTag();
    const category = (await createCategory())._id;
    const tagIds = [tag._id];
    const dinner = await createExpenseDoc({ amount: 80, category, tagIds });
    const untagged = await createExpenseDoc({ amount: 30, category });
    await ExpenseModel.updateOne({ _id: dinner._id }, { realAmount: 40 });
    // Descontado de la cena; el segundo lo está de un gasto sin el tag; el tercero no está vinculado
    await createIncomeDoc({ amount: 40, category, tagIds, linkedExpenseId: dinner._id });
    await createIncomeDoc({ amount: 5, category, tagIds, linkedExpenseId: untagged._id });
    await createIncomeDoc({ amount: 10, category, tagIds });

    const { body } = await getSummary(tag._id);

    expect(body.totals).toEqual({ expenses: 40, incomes: 15, fromProjects: 0 });
    expect(body.byCategory).toEqual([
      { category: expect.objectContaining({ name: 'Comida' }), expenses: 40, incomes: 15 },
    ]);
    expect(
      body.movements
        .filter((m: { isDiscounted: boolean }) => m.isDiscounted)
        .map((m: { amount: number }) => m.amount),
    ).toEqual([40]);
  });

  it('incluye los gastos de proyectos de ahorro e indica cuánto suponen', async () => {
    const tag = await createTag();
    const category = (await createCategory())._id;
    const project = await createSavingProject();
    const tagIds = [tag._id];
    await createExpenseDoc({ amount: 60, category, tagIds, projectId: project._id });
    await createExpenseDoc({ amount: 40, category, tagIds });

    const { body } = await getSummary(tag._id);

    expect(body.totals).toEqual({ expenses: 100, incomes: 0, fromProjects: 60 });
    expect(body.movements.map((m: { savingProject: unknown }) => m.savingProject)).toContainEqual({
      _id: String(project._id),
      name: 'Vacaciones',
    });
  });

  it('un tag sin movimientos devuelve todo a cero', async () => {
    const { body } = await getSummary((await createTag())._id);

    expect(body).toMatchObject({
      totals: { expenses: 0, incomes: 0, fromProjects: 0 },
      byCategory: [],
      movements: [],
    });
  });

  it('no falla si la categoría de un movimiento ya no existe', async () => {
    const tag = await createTag();
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, tagIds: [tag._id] });
    await CategoryModel.deleteOne({ _id: category._id });

    const { body } = await getSummary(tag._id);

    expect(body.byCategory).toEqual([{ category: null, expenses: 10, incomes: 0 }]);
  });

  it('responde 403, 404 y 400 si el tag es ajeno, no existe o el id no es válido', async () => {
    expect((await getSummary((await createTag('Ajeno', OTHER_USER))._id)).status).toBe(403);
    expect((await getSummary(new Types.ObjectId())).status).toBe(404);
    expect((await getSummary('oporto')).status).toBe(400);
  });
});
