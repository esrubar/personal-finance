import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { deleteCategory, updateCategory } from './categoryService';
import { CategoryModel } from './categoryModel';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { createAuditable } from '../auditable/auditableService';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
} from '../../test/helpers';

const findCategory = (id: Types.ObjectId) => CategoryModel.findById(id).lean();

describe('updateCategory', () => {
  it('actualiza una categoría propia', async () => {
    const category = await createCategory('Comida');

    const updated = await updateCategory(
      category._id.toString(),
      { name: 'Supermercado', isEnabled: false },
      USER,
    );

    expect(updated.name).toBe('Supermercado');
    expect(await findCategory(category._id)).toMatchObject({
      name: 'Supermercado',
      isEnabled: false,
    });
  });

  it('rechaza una categoría de otro usuario y no la modifica', async () => {
    const category = await createCategory('Comida', OTHER_USER);
    const before = await findCategory(category._id);

    await expect(
      updateCategory(category._id.toString(), { name: 'Robada' }, USER),
    ).rejects.toMatchObject({ status: 403 });

    expect(await findCategory(category._id)).toEqual(before);
  });

  it('responde 404 si la categoría no existe', async () => {
    await expect(
      updateCategory(new Types.ObjectId().toString(), { name: 'Nada' }, USER),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('ignora el auditable que envía el cliente', async () => {
    const category = await createCategory('Comida');

    await updateCategory(
      category._id.toString(),
      {
        name: 'Supermercado',
        auditable: {
          createdBy: OTHER_USER,
          updatedBy: OTHER_USER,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        },
        'auditable.createdBy': OTHER_USER,
      },
      USER,
    );

    const saved = await findCategory(category._id);
    expect(saved?.name).toBe('Supermercado');
    expect(saved?.auditable).toMatchObject({
      createdBy: USER,
      updatedBy: USER,
      createdAt: category.auditable.createdAt,
    });
  });

  it('ignora el _id que envía el cliente', async () => {
    const category = await createCategory('Comida');

    await updateCategory(
      category._id.toString(),
      { _id: new Types.ObjectId().toString(), name: 'Supermercado' },
      USER,
    );

    expect((await findCategory(category._id))?.name).toBe('Supermercado');
  });
});

describe('deleteCategory', () => {
  it('borra una categoría propia', async () => {
    const category = await createCategory();

    await deleteCategory(category._id.toString(), USER);

    expect(await findCategory(category._id)).toBeNull();
  });

  it('rechaza una categoría de otro usuario y no la borra', async () => {
    const category = await createCategory('Comida', OTHER_USER);
    const before = await findCategory(category._id);

    await expect(deleteCategory(category._id.toString(), USER)).rejects.toMatchObject({
      status: 403,
    });

    expect(await findCategory(category._id)).toEqual(before);
  });

  it('responde 404 si la categoría no existe', async () => {
    await expect(deleteCategory(new Types.ObjectId().toString(), USER)).rejects.toMatchObject({
      status: 404,
    });
  });

  describe('con movimientos', () => {
    // Solo puede haber un presupuesto por categoría y mes: para tener varios, cambiar el mes
    const createBudget = (categoryId: Types.ObjectId, userName = USER, month = 1) =>
      CategoryBudgetModel.create({
        categoryId: categoryId.toString(),
        month,
        year: 2026,
        budgetAmount: 100,
        auditable: createAuditable(userName),
      });

    it.each([
      {
        uses: 'gastos',
        create: async (category: Types.ObjectId) => {
          await createExpenseDoc({ amount: 10, category });
          await createExpenseDoc({ amount: 20, category });
        },
        message: 'La categoría tiene 2 gastos; desactívala en lugar de borrarla',
      },
      {
        uses: 'un ingreso',
        create: (category: Types.ObjectId) => createIncomeDoc({ amount: 10, category }),
        message: 'La categoría tiene 1 ingreso; desactívala en lugar de borrarla',
      },
      {
        uses: 'un presupuesto',
        create: (category: Types.ObjectId) => createBudget(category),
        message: 'La categoría tiene 1 presupuesto; desactívala en lugar de borrarla',
      },
      {
        uses: 'de todo',
        create: async (category: Types.ObjectId) => {
          await createExpenseDoc({ amount: 10, category });
          await createIncomeDoc({ amount: 10, category });
          await createBudget(category);
          await createBudget(category, USER, 2);
        },
        message:
          'La categoría tiene 1 gasto, 1 ingreso y 2 presupuestos; desactívala en lugar de borrarla',
      },
    ])('si tiene $uses responde 409 y no la borra', async ({ create, message }) => {
      const category = await createCategory();
      await create(category._id);

      await expect(deleteCategory(category._id.toString(), USER)).rejects.toMatchObject({
        status: 409,
        message,
      });

      expect(await findCategory(category._id)).not.toBeNull();
    });

    it('no cuenta los movimientos de otro usuario', async () => {
      const category = await createCategory();
      await createExpenseDoc({ amount: 10, category: category._id, userName: OTHER_USER });
      await createBudget(category._id, OTHER_USER);

      await deleteCategory(category._id.toString(), USER);

      expect(await findCategory(category._id)).toBeNull();
    });

    it('no cuenta los movimientos de otra categoría', async () => {
      const category = await createCategory('Comida');
      const other = await createCategory('Ocio');
      await createExpenseDoc({ amount: 10, category: other._id });
      await createBudget(other._id);

      await deleteCategory(category._id.toString(), USER);

      expect(await findCategory(category._id)).toBeNull();
    });
  });
});
