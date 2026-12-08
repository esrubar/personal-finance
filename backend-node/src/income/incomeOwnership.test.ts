import { beforeEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createIncome, createIncomes, updateIncome } from './incomeService';
import { IncomeModel } from './incomeModel';
import { ExpenseModel } from '../expense/expenseModel';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
} from '../../test/helpers';

const categoryNotFound = { status: 400, message: 'La categoría no existe' };
const expenseNotFound = { status: 400, message: 'El gasto vinculado no existe' };

/**
 * Un ingreso solo puede apuntar a categorías y gastos del usuario. Qué campos acepta el cliente
 * (lista blanca, ids bien formados, categoría obligatoria) lo decide el esquema: ver
 * incomeRoutes.test.ts.
 */
describe('referencias de un ingreso a entidades de otro usuario', () => {
  let own: Types.ObjectId;
  let foreign: Types.ObjectId;
  /** Gasto de 100 € de otro usuario. */
  let foreignExpense: Types.ObjectId;

  beforeEach(async () => {
    own = (await createCategory('Nómina'))._id;
    foreign = (await createCategory('Nómina', OTHER_USER))._id;
    foreignExpense = (
      await createExpenseDoc({ amount: 100, category: foreign, userName: OTHER_USER })
    )._id;
  });

  /** Un ingreso ya validado por el esquema (la categoría llega como id). */
  const incomeData = (
    category: Types.ObjectId,
    extra: { linkedExpenseId?: string; amount?: number; description?: string } = {},
  ) => ({
    amount: 10,
    category: category.toString(),
    transactionDate: new Date(),
    ...extra,
  });

  const foreignExpenseRealAmount = async () =>
    (await ExpenseModel.findById(foreignExpense).lean())?.realAmount;

  describe('createIncome', () => {
    it('rechaza una categoría de otro usuario y no guarda nada', async () => {
      await expect(createIncome(incomeData(foreign), USER)).rejects.toMatchObject(categoryNotFound);

      expect(await IncomeModel.countDocuments()).toBe(0);
    });

    it('rechaza una categoría que no existe', async () => {
      await expect(createIncome(incomeData(new Types.ObjectId()), USER)).rejects.toMatchObject(
        categoryNotFound,
      );

      expect(await IncomeModel.countDocuments()).toBe(0);
    });

    it('rechaza un gasto vinculado de otro usuario y no lo modifica', async () => {
      await expect(
        createIncome(incomeData(own, { linkedExpenseId: foreignExpense.toString() }), USER),
      ).rejects.toMatchObject(expenseNotFound);

      expect(await IncomeModel.countDocuments()).toBe(0);
      expect(await foreignExpenseRealAmount()).toBe(100);
    });
  });

  describe('createIncomes', () => {
    it('si una categoría es de otro usuario no guarda ninguno', async () => {
      await expect(
        createIncomes([incomeData(own), incomeData(foreign)], USER),
      ).rejects.toMatchObject(categoryNotFound);

      expect(await IncomeModel.countDocuments()).toBe(0);
    });

    it('no vincula un gasto de otro usuario ni lo modifica', async () => {
      await createIncomes([incomeData(own, { linkedExpenseId: foreignExpense.toString() })], USER);

      expect((await IncomeModel.findOne().lean())?.linkedExpenseId).toBeNull();
      expect(await foreignExpenseRealAmount()).toBe(100);
    });

    it('no vincula un gasto de otro usuario por su tempId', async () => {
      await ExpenseModel.updateOne({ _id: foreignExpense }, { tempId: 'tmp-ajeno' });

      await createIncomes([incomeData(own, { linkedExpenseId: 'tmp-ajeno' })], USER);

      expect((await IncomeModel.findOne().lean())?.linkedExpenseId).toBeNull();
      expect(await foreignExpenseRealAmount()).toBe(100);
    });
  });

  describe('updateIncome', () => {
    it('no permite cambiar a una categoría de otro usuario', async () => {
      const income = await createIncomeDoc({ amount: 10, category: own });

      await expect(
        updateIncome(income._id.toString(), incomeData(foreign, { amount: 20 }), USER),
      ).rejects.toMatchObject(categoryNotFound);

      const stored = await IncomeModel.findById(income._id).lean();
      expect(stored?.amount).toBe(10);
      expect(stored?.category.toString()).toBe(own.toString());
    });

    it('no permite vincular un gasto de otro usuario', async () => {
      const income = await createIncomeDoc({ amount: 10, category: own });

      await expect(
        updateIncome(
          income._id.toString(),
          { linkedExpenseId: foreignExpense.toString(), amount: 20 },
          USER,
        ),
      ).rejects.toMatchObject(expenseNotFound);

      const stored = await IncomeModel.findById(income._id).lean();
      expect(stored).toMatchObject({ amount: 10 });
      expect(stored?.linkedExpenseId).toBeUndefined();
      expect(await foreignExpenseRealAmount()).toBe(100);
    });

    it('cambia a otra categoría propia', async () => {
      const other = (await createCategory('Regalos'))._id;
      const income = await createIncomeDoc({ amount: 10, category: own });

      await updateIncome(
        income._id.toString(),
        incomeData(other, { description: 'Editado' }),
        USER,
      );

      const stored = await IncomeModel.findById(income._id).lean();
      expect(stored?.description).toBe('Editado');
      expect(stored?.category.toString()).toBe(other.toString());
    });
  });
});
