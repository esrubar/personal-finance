import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { createAuditable } from '../src/auditable/auditableService';
import { CategoryModel } from '../src/category/categoryModel';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { ExpenseModel } from '../src/expense/expenseModel';
import { IncomeModel } from '../src/income/incomeModel';
import { TagModel } from '../src/tag/tagModel';
import {
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createTag,
} from './helpers';

beforeAll(() => TagModel.init());

const convert = (body: object) =>
  request(app).post('/api/tags/from-category').set('Cookie', authCookie(USER)).send(body);

const setup = async () => ({
  source: await createCategory('Boda Marta'),
  target: await createCategory('Bodas'),
});

describe('POST /api/tags/from-category', () => {
  it('pasa los movimientos a la otra categoría con el tag y desactiva la antigua', async () => {
    const { source, target } = await setup();
    const other = await createCategory('Comida');
    const trip = await createTag('Viaje');
    const gift = await createExpenseDoc({ amount: 100, category: source._id, tagIds: [trip._id] });
    const refund = await createIncomeDoc({ amount: 20, category: source._id });
    const untouched = await createExpenseDoc({ amount: 5, category: other._id });

    const res = await convert({
      categoryId: source._id,
      targetCategoryId: target._id,
      name: 'Boda Marta',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      tag: { name: 'Boda Marta' },
      expenses: 1,
      incomes: 1,
      budgets: 0,
    });
    const tagId = new Types.ObjectId(res.body.tag._id as string);
    expect(await ExpenseModel.findById(gift._id).lean()).toMatchObject({
      category: target._id,
      tagIds: [trip._id, tagId],
      amount: 100,
      realAmount: 100,
    });
    expect(await IncomeModel.findById(refund._id).lean()).toMatchObject({
      category: target._id,
      tagIds: [tagId],
    });
    expect(await ExpenseModel.findById(untouched._id).lean()).toMatchObject({
      category: other._id,
      tagIds: [],
    });
    expect((await CategoryModel.findById(source._id))?.isEnabled).toBe(false);
    expect((await CategoryModel.findById(target._id))?.isEnabled).toBe(true);
  });

  it('funciona con movimientos anteriores a los tags', async () => {
    const { source, target } = await setup();
    const expense = await createExpenseDoc({ amount: 100, category: source._id });
    await ExpenseModel.collection.updateMany({}, { $unset: { tagIds: '' } });

    await convert({ categoryId: source._id, targetCategoryId: target._id, name: 'Boda Marta' });

    expect((await ExpenseModel.findById(expense._id))?.tagIds).toHaveLength(1);
  });

  it('reutiliza el tag si ya existe uno con ese nombre', async () => {
    const { source, target } = await setup();
    const tag = await createTag('boda marta');

    const res = await convert({
      categoryId: source._id,
      targetCategoryId: target._id,
      name: 'Boda Marta',
    });

    expect(res.body.tag._id).toBe(String(tag._id));
    expect(await TagModel.countDocuments()).toBe(1);
  });

  it('no toca los presupuestos e indica cuántos quedan', async () => {
    const { source, target } = await setup();
    await CategoryBudgetModel.create({
      categoryId: source._id.toString(),
      month: 1,
      year: 2026,
      budgetAmount: 100,
      auditable: createAuditable(USER),
    });

    const res = await convert({
      categoryId: source._id,
      targetCategoryId: target._id,
      name: 'Boda Marta',
    });

    expect(res.body.budgets).toBe(1);
    expect(await CategoryBudgetModel.findOne().lean()).toMatchObject({
      categoryId: source._id.toString(),
      budgetAmount: 100,
    });
  });

  describe('si no es válido responde 400 y no cambia nada', () => {
    const expectRejected = async (body: object, message: string, source: Types.ObjectId) => {
      const expense = await createExpenseDoc({ amount: 100, category: source });

      const res = await convert(body);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message });
      expect(await ExpenseModel.findById(expense._id).lean()).toMatchObject({
        category: source,
        tagIds: [],
      });
      expect((await CategoryModel.findById(source))?.isEnabled).toBe(true);
      expect(await TagModel.countDocuments()).toBe(0);
    };

    it('la misma categoría', async () => {
      const { source } = await setup();
      await expectRejected(
        { categoryId: source._id, targetCategoryId: source._id, name: 'X' },
        'Elige una categoría distinta de la que vas a convertir',
        source._id,
      );
    });

    it('una categoría de otro usuario', async () => {
      const { source } = await setup();
      const foreign = await createCategory('Bodas', OTHER_USER);
      await expectRejected(
        { categoryId: source._id, targetCategoryId: foreign._id, name: 'X' },
        'La categoría no existe',
        source._id,
      );
    });

    it('una categoría de otro tipo', async () => {
      const { source, target } = await setup();
      await CategoryModel.updateOne({ _id: source._id }, { type: 'expense' });
      await CategoryModel.updateOne({ _id: target._id }, { type: 'income' });
      await expectRejected(
        { categoryId: source._id, targetCategoryId: target._id, name: 'X' },
        'Las dos categorías deben ser del mismo tipo',
        source._id,
      );
    });

    it('sin nombre o sin categoría de destino', async () => {
      const { source, target } = await setup();
      await expectRejected(
        { categoryId: source._id, targetCategoryId: target._id, name: ' ' },
        'El nombre es obligatorio',
        source._id,
      );
      await expectRejected(
        { categoryId: source._id, name: 'X' },
        'Falta la categoría de destino',
        source._id,
      );
    });
  });
});
