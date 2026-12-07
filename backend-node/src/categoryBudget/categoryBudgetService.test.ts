import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { create } from './categoryBudgetService';
import { CategoryBudgetModel } from './categoryBudgetModel';
import { OTHER_USER, USER, createCategory } from '../../test/helpers';

const categoryNotFound = { status: 400, message: 'La categoría no existe' };

const budgetData = (categoryId: unknown, extra: Record<string, unknown> = {}) => ({
  categoryId,
  month: 1,
  year: 2026,
  budgetAmount: 100,
  ...extra,
});

describe('categoryBudgetService.create', () => {
  it('crea el presupuesto de una categoría propia', async () => {
    const category = (await createCategory())._id.toString();

    await create(budgetData(category), USER);

    expect(await CategoryBudgetModel.findOne().lean()).toMatchObject({
      categoryId: category,
      month: 1,
      year: 2026,
      budgetAmount: 100,
    });
  });

  it.each([
    ['de otro usuario', async () => (await createCategory('Comida', OTHER_USER))._id.toString()],
    ['que no existe', async () => new Types.ObjectId().toString()],
    ['vacía', async () => undefined],
    ['con un objeto', async () => ({ $ne: null })],
  ])('rechaza una categoría %s y no guarda nada', async (_, categoryId) => {
    await expect(create(budgetData(await categoryId()), USER)).rejects.toMatchObject(
      categoryNotFound,
    );

    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
  });

  it('solo guarda los campos permitidos: ignora _id y otros', async () => {
    const category = (await createCategory())._id.toString();
    const _id = new Types.ObjectId();

    const budget = await create(budgetData(category, { _id, extra: 'x' }), USER);

    expect(budget._id.toString()).not.toBe(_id.toString());
    expect(await CategoryBudgetModel.findOne().lean()).not.toHaveProperty('extra');
  });
});
