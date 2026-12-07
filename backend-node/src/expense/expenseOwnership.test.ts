import { beforeEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createExpense, createExpenses, updateExpense } from './expenseService';
import { ExpenseModel } from './expenseModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createSavingProject,
} from '../../test/helpers';

const categoryNotFound = { status: 400, message: 'La categoría no existe' };
const projectNotFound = { status: 400, message: 'El proyecto de ahorro no existe' };

const balance = async (id: Types.ObjectId) =>
  (await SavingProjectModel.findById(id).lean())?.amount;

/** Un gasto solo puede apuntar a categorías y proyectos del usuario. */
describe('referencias de un gasto a entidades de otro usuario', () => {
  let own: Types.ObjectId;
  let foreign: Types.ObjectId;

  beforeEach(async () => {
    own = (await createCategory('Comida'))._id;
    foreign = (await createCategory('Comida', OTHER_USER))._id;
  });

  /** Lo que envían ExpenseForm y la importación bancaria. */
  const expenseData = (category: Types.ObjectId, extra: Record<string, unknown> = {}) => ({
    amount: 10,
    category: { _id: category.toString(), name: '' },
    transactionDate: new Date(),
    ...extra,
  });

  describe('createExpense', () => {
    it('rechaza una categoría de otro usuario y no guarda nada', async () => {
      await expect(createExpense(expenseData(foreign), USER)).rejects.toMatchObject(
        categoryNotFound,
      );

      expect(await ExpenseModel.countDocuments()).toBe(0);
    });

    it('rechaza un gasto sin categoría o con una que no existe', async () => {
      await expect(createExpense({ amount: 10 }, USER)).rejects.toMatchObject(categoryNotFound);
      await expect(createExpense(expenseData(new Types.ObjectId()), USER)).rejects.toMatchObject(
        categoryNotFound,
      );

      expect(await ExpenseModel.countDocuments()).toBe(0);
    });

    it('no resta del saldo de un proyecto de otro usuario', async () => {
      const project = await createSavingProject(500, OTHER_USER);

      await expect(
        createExpense(expenseData(own, { projectId: project._id.toString() }), USER),
      ).rejects.toMatchObject(projectNotFound);

      expect(await ExpenseModel.countDocuments()).toBe(0);
      expect(await balance(project._id)).toBe(500);
    });

    it('solo guarda los campos permitidos: ignora _id, realAmount y otros', async () => {
      const _id = new Types.ObjectId();

      const expense = await createExpense(
        expenseData(own, { _id, realAmount: 999, incomes: [{ amount: 5 }], extra: 'x' }),
        USER,
      );

      expect(expense._id.toString()).not.toBe(_id.toString());
      const stored = await ExpenseModel.findById(expense._id).lean();
      expect(stored).toMatchObject({ amount: 10, realAmount: 10 });
      expect(stored?.category.toString()).toBe(own.toString());
      expect(stored).not.toHaveProperty('incomes');
      expect(stored).not.toHaveProperty('extra');
    });
  });

  describe('createExpenses', () => {
    it('si una categoría es de otro usuario no guarda ninguno ni toca el proyecto', async () => {
      const project = await createSavingProject(1000);

      await expect(
        createExpenses(
          [
            expenseData(own, { savingProject: { _id: project._id.toString() } }),
            expenseData(foreign),
          ] as any,
          USER,
        ),
      ).rejects.toMatchObject(categoryNotFound);

      expect(await ExpenseModel.countDocuments()).toBe(0);
      expect(await balance(project._id)).toBe(1000);
    });

    it('no resta del saldo de un proyecto de otro usuario', async () => {
      const project = await createSavingProject(500, OTHER_USER);

      await expect(
        createExpenses(
          [expenseData(own, { savingProject: { _id: project._id.toString() } })] as any,
          USER,
        ),
      ).rejects.toMatchObject(projectNotFound);

      expect(await ExpenseModel.countDocuments()).toBe(0);
      expect(await balance(project._id)).toBe(500);
    });

    it('ignora el _id que envía el cliente y conserva el tempId', async () => {
      const _id = new Types.ObjectId();

      await createExpenses([expenseData(own, { _id, tempId: 'tmp-1' })] as any, USER);

      const [stored] = await ExpenseModel.find().lean();
      expect(stored._id.toString()).not.toBe(_id.toString());
      expect(stored.tempId).toBe('tmp-1');
    });

    it('no pisa un gasto existente aunque el cliente mande su _id', async () => {
      const existing = await createExpenseDoc({
        amount: 50,
        category: foreign,
        userName: OTHER_USER,
      });

      await createExpenses([expenseData(own, { _id: existing._id })] as any, USER);

      expect(await ExpenseModel.countDocuments()).toBe(2);
      expect(await ExpenseModel.findById(existing._id).lean()).toMatchObject({
        amount: 50,
        auditable: { createdBy: OTHER_USER },
      });
    });
  });

  describe('updateExpense', () => {
    it('no permite cambiar a una categoría de otro usuario', async () => {
      const expense = await createExpenseDoc({ amount: 10, category: own });

      await expect(
        updateExpense(expense._id.toString(), expenseData(foreign, { amount: 20 }), USER),
      ).rejects.toMatchObject(categoryNotFound);

      const stored = await ExpenseModel.findById(expense._id).lean();
      expect(stored?.amount).toBe(10);
      expect(stored?.category.toString()).toBe(own.toString());
    });

    it('no permite mover el gasto a un proyecto de otro usuario', async () => {
      const project = await createSavingProject(500, OTHER_USER);
      const expense = await createExpenseDoc({ amount: 10, category: own });

      await expect(
        updateExpense(
          expense._id.toString(),
          expenseData(own, { projectId: project._id.toString() }),
          USER,
        ),
      ).rejects.toMatchObject(projectNotFound);

      expect((await ExpenseModel.findById(expense._id).lean())?.projectId).toBeUndefined();
      expect(await balance(project._id)).toBe(500);
    });

    it('cambia a otra categoría propia', async () => {
      const other = (await createCategory('Casa'))._id;
      const expense = await createExpenseDoc({ amount: 10, category: own });

      await updateExpense(expense._id.toString(), expenseData(other), USER);

      const stored = await ExpenseModel.findById(expense._id).lean();
      expect(stored?.category.toString()).toBe(other.toString());
    });

    it('solo cambia los campos permitidos: ignora tempId, realAmount y auditable', async () => {
      const expense = await createExpenseDoc({ amount: 10, category: own, tempId: 'tmp-1' });

      await updateExpense(
        expense._id.toString(),
        { description: 'Editado', tempId: 'otro', realAmount: 999, extra: 'x' },
        USER,
      );

      const stored = await ExpenseModel.findById(expense._id).lean();
      expect(stored).toMatchObject({ description: 'Editado', tempId: 'tmp-1', realAmount: 10 });
      expect(stored?.category.toString()).toBe(own.toString());
      expect(stored).not.toHaveProperty('extra');
    });
  });
});
