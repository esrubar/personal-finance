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

/**
 * Un gasto solo puede apuntar a categorías y proyectos del usuario. Qué campos acepta el cliente
 * (lista blanca, ids bien formados, categoría obligatoria) lo decide el esquema: ver
 * expenseRoutes.test.ts.
 */
describe('referencias de un gasto a entidades de otro usuario', () => {
  let own: Types.ObjectId;
  let foreign: Types.ObjectId;

  beforeEach(async () => {
    own = (await createCategory('Comida'))._id;
    foreign = (await createCategory('Comida', OTHER_USER))._id;
  });

  /** Un gasto ya validado por el esquema (la categoría llega como id). */
  const expenseData = (
    category: Types.ObjectId,
    extra: { projectId?: string; amount?: number } = {},
  ) => ({
    amount: 10,
    category: category.toString(),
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

    it('rechaza una categoría que no existe', async () => {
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
  });

  describe('createExpenses', () => {
    it('si una categoría es de otro usuario no guarda ninguno ni toca el proyecto', async () => {
      const project = await createSavingProject(1000);

      await expect(
        createExpenses(
          [expenseData(own, { projectId: project._id.toString() }), expenseData(foreign)],
          USER,
        ),
      ).rejects.toMatchObject(categoryNotFound);

      expect(await ExpenseModel.countDocuments()).toBe(0);
      expect(await balance(project._id)).toBe(1000);
    });

    it('no resta del saldo de un proyecto de otro usuario', async () => {
      const project = await createSavingProject(500, OTHER_USER);

      await expect(
        createExpenses([expenseData(own, { projectId: project._id.toString() })], USER),
      ).rejects.toMatchObject(projectNotFound);

      expect(await ExpenseModel.countDocuments()).toBe(0);
      expect(await balance(project._id)).toBe(500);
    });

    it('guarda el tempId de la importación', async () => {
      await createExpenses([{ ...expenseData(own), tempId: 'tmp-1' }], USER);

      const [stored] = await ExpenseModel.find().lean();
      expect(stored.tempId).toBe('tmp-1');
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
  });
});
