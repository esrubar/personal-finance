import { beforeAll, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import {
  DUPLICATE_BUDGET_MESSAGE,
  create,
  deleteCategoryBudget,
  getAll,
  updateCategoryBudget,
} from './categoryBudgetService';
import { CategoryBudgetModel } from './categoryBudgetModel';
import { createAuditable } from '../auditable/auditableService';
import { OTHER_USER, USER, createCategory } from '../../test/helpers';

const categoryNotFound = { status: 400, message: 'La categoría no existe' };

const budgetData = (categoryId: unknown, extra: Record<string, unknown> = {}) => ({
  categoryId,
  month: 1,
  year: 2026,
  budgetAmount: 100,
  ...extra,
});

// El índice único tiene que existir antes de probar los duplicados
beforeAll(() => CategoryBudgetModel.init());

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

describe('categoryBudgetService.create con un presupuesto repetido', () => {
  const conflict = { status: 409, message: DUPLICATE_BUDGET_MESSAGE };

  it('rechaza otro presupuesto para la misma categoría y mes con un 409', async () => {
    const category = (await createCategory())._id.toString();
    await create(budgetData(category), USER);

    await expect(create(budgetData(category, { budgetAmount: 200 }), USER)).rejects.toMatchObject(
      conflict,
    );

    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
  });

  it.each([
    ['otro mes', { month: 2 }],
    ['otro año', { year: 2027 }],
  ])('permite la misma categoría en %s', async (_, extra) => {
    const category = (await createCategory())._id.toString();
    await create(budgetData(category), USER);

    await create(budgetData(category, extra), USER);

    expect(await CategoryBudgetModel.countDocuments()).toBe(2);
  });

  it('permite otra categoría en el mismo mes', async () => {
    await create(budgetData((await createCategory('Comida'))._id.toString()), USER);

    await create(budgetData((await createCategory('Ocio'))._id.toString()), USER);

    expect(await CategoryBudgetModel.countDocuments()).toBe(2);
  });

  it('no choca con el presupuesto de otro usuario para la misma categoría y mes', async () => {
    const category = (await createCategory())._id.toString();
    // Mismo categoryId con otro dueño: solo se puede dar insertando a mano
    await CategoryBudgetModel.create({
      categoryId: category,
      month: 1,
      year: 2026,
      budgetAmount: 100,
      auditable: createAuditable(OTHER_USER),
    });

    await create(budgetData(category), USER);

    expect(await CategoryBudgetModel.countDocuments()).toBe(2);
  });
});

const notFound = { status: 404, message: 'El presupuesto no existe' };
const forbidden = { status: 403, message: 'No tienes permiso para acceder a este presupuesto' };

/** Crea un presupuesto de enero de 2026 para una categoría nueva del usuario. */
const createBudget = async (userName = USER, categoryName = 'Comida') => {
  const category = (await createCategory(categoryName, userName))._id.toString();
  const budget = await create(budgetData(category), userName);
  return { category, id: budget._id.toString() };
};

describe('categoryBudgetService.updateCategoryBudget', () => {
  it('actualiza importe, mes, año y categoría y el auditable', async () => {
    const { id } = await createBudget();
    const other = (await createCategory('Ocio'))._id.toString();

    await updateCategoryBudget(
      id,
      { categoryId: other, month: 5, year: 2027, budgetAmount: 300 },
      USER,
    );

    const saved = await CategoryBudgetModel.findById(id).lean();
    expect(saved).toMatchObject({ categoryId: other, month: 5, year: 2027, budgetAmount: 300 });
    expect(saved!.auditable.updatedBy).toBe(USER);
  });

  it('solo cambia los campos enviados y ignora _id, auditable y otros', async () => {
    const { category, id } = await createBudget();

    await updateCategoryBudget(
      id,
      {
        budgetAmount: 150,
        _id: new Types.ObjectId(),
        auditable: { createdBy: OTHER_USER },
        extra: 'x',
      },
      USER,
    );

    const saved = await CategoryBudgetModel.findById(id).lean();
    expect(saved).toMatchObject({ categoryId: category, month: 1, year: 2026, budgetAmount: 150 });
    expect(saved!.auditable.createdBy).toBe(USER);
    expect(saved).not.toHaveProperty('extra');
  });

  it('responde 409 si choca con otro presupuesto de la misma categoría y mes', async () => {
    const { category } = await createBudget();
    const march = await create(budgetData(category, { month: 3 }), USER);

    await expect(
      updateCategoryBudget(march._id.toString(), { month: 1 }, USER),
    ).rejects.toMatchObject({ status: 409, message: DUPLICATE_BUDGET_MESSAGE });

    expect((await CategoryBudgetModel.findById(march._id).lean())!.month).toBe(3);
  });

  it('permite guardar el mismo presupuesto sin cambiar la categoría ni el mes', async () => {
    const { category, id } = await createBudget();

    await updateCategoryBudget(id, { categoryId: category, month: 1, budgetAmount: 120 }, USER);

    expect((await CategoryBudgetModel.findById(id).lean())!.budgetAmount).toBe(120);
  });

  it('rechaza mover el presupuesto a una categoría de otro usuario', async () => {
    const { category, id } = await createBudget();
    const foreign = (await createCategory('Ajena', OTHER_USER))._id.toString();

    await expect(updateCategoryBudget(id, { categoryId: foreign }, USER)).rejects.toMatchObject(
      categoryNotFound,
    );

    expect((await CategoryBudgetModel.findById(id).lean())!.categoryId).toBe(category);
  });

  it('responde 403 si el presupuesto es de otro usuario y no lo cambia', async () => {
    const { id } = await createBudget(OTHER_USER);

    await expect(updateCategoryBudget(id, { budgetAmount: 1 }, USER)).rejects.toMatchObject(
      forbidden,
    );

    expect((await CategoryBudgetModel.findById(id).lean())!.budgetAmount).toBe(100);
  });

  it('responde 404 si el presupuesto no existe', async () => {
    await expect(
      updateCategoryBudget(new Types.ObjectId().toString(), { budgetAmount: 1 }, USER),
    ).rejects.toMatchObject(notFound);
  });
});

describe('categoryBudgetService.deleteCategoryBudget', () => {
  it('borra un presupuesto propio', async () => {
    const { id } = await createBudget();

    await deleteCategoryBudget(id, USER);

    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
  });

  it('responde 403 si es de otro usuario y no lo borra', async () => {
    const { id } = await createBudget(OTHER_USER);

    await expect(deleteCategoryBudget(id, USER)).rejects.toMatchObject(forbidden);

    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
  });

  it('responde 404 si no existe', async () => {
    await expect(deleteCategoryBudget(new Types.ObjectId().toString(), USER)).rejects.toMatchObject(
      notFound,
    );
  });

  it('libera la categoría y el mes para crear otro presupuesto', async () => {
    const { category, id } = await createBudget();

    await deleteCategoryBudget(id, USER);
    await create(budgetData(category, { budgetAmount: 50 }), USER);

    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
  });
});

describe('categoryBudgetService.getAll', () => {
  it('devuelve los presupuestos del usuario con el nombre de su categoría', async () => {
    const comida = (await createCategory('Comida'))._id.toString();
    const ocio = (await createCategory('Ocio'))._id.toString();
    await create(budgetData(comida), USER);
    await create(budgetData(ocio, { budgetAmount: 40 }), USER);

    const budgets = await getAll(USER);

    expect(budgets).toHaveLength(2);
    expect(budgets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ categoryId: comida, categoryName: 'Comida', budgetAmount: 100 }),
        expect.objectContaining({ categoryId: ocio, categoryName: 'Ocio', budgetAmount: 40 }),
      ]),
    );
    expect(typeof budgets[0]._id).toBe('string');
  });

  it('ordena del mes más reciente al más antiguo', async () => {
    const category = (await createCategory())._id.toString();
    await create(budgetData(category, { month: 11, year: 2025 }), USER);
    await create(budgetData(category, { month: 2, year: 2026 }), USER);
    await create(budgetData(category, { month: 1, year: 2026 }), USER);

    const budgets = await getAll(USER);

    expect(budgets.map((b) => [b.year, b.month])).toEqual([
      [2026, 2],
      [2026, 1],
      [2025, 11],
    ]);
  });

  it('no incluye los presupuestos de otros usuarios', async () => {
    await createBudget(OTHER_USER);

    expect(await getAll(USER)).toEqual([]);
  });

  it('deja categoryName sin definir si la categoría ya no existe', async () => {
    await CategoryBudgetModel.create({
      categoryId: new Types.ObjectId().toString(),
      month: 1,
      year: 2026,
      budgetAmount: 100,
      auditable: createAuditable(USER),
    });

    const [budget] = await getAll(USER);

    expect(budget.categoryName).toBeUndefined();
  });
});
