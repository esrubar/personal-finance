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

/** Un ingreso solo puede apuntar a categorías y gastos del usuario. */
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

  /** Lo que envían IncomeForm y la importación bancaria. */
  const incomeData = (category: Types.ObjectId, extra: Record<string, unknown> = {}) => ({
    amount: 10,
    category: { _id: category.toString(), name: '' },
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

    it('rechaza un ingreso sin categoría o con una que no existe', async () => {
      await expect(createIncome({ amount: 10 }, USER)).rejects.toMatchObject(categoryNotFound);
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

    it.each([
      ['id mal formado', 'no-es-un-id'],
      ['objeto', { $ne: null }],
    ])('rechaza un gasto vinculado con %s', async (_, linkedExpenseId) => {
      await expect(createIncome(incomeData(own, { linkedExpenseId }), USER)).rejects.toMatchObject(
        expenseNotFound,
      );

      expect(await IncomeModel.countDocuments()).toBe(0);
    });

    it('solo guarda los campos permitidos: ignora _id y otros', async () => {
      const _id = new Types.ObjectId();

      const income = await createIncome(incomeData(own, { _id, extra: 'x' }), USER);

      expect(income._id.toString()).not.toBe(_id.toString());
      const stored = await IncomeModel.findById(income._id).lean();
      expect(stored?.amount).toBe(10);
      expect(stored?.category.toString()).toBe(own.toString());
      expect(stored).not.toHaveProperty('extra');
    });
  });

  describe('createIncomes', () => {
    it('si una categoría es de otro usuario no guarda ninguno', async () => {
      await expect(
        createIncomes([incomeData(own), incomeData(foreign)] as any, USER),
      ).rejects.toMatchObject(categoryNotFound);

      expect(await IncomeModel.countDocuments()).toBe(0);
    });

    it('no vincula un gasto de otro usuario ni lo modifica', async () => {
      await createIncomes(
        [incomeData(own, { linkedExpenseId: foreignExpense.toString() })] as any,
        USER,
      );

      expect((await IncomeModel.findOne().lean())?.linkedExpenseId).toBeNull();
      expect(await foreignExpenseRealAmount()).toBe(100);
    });

    it('no vincula un gasto de otro usuario por su tempId', async () => {
      await ExpenseModel.updateOne({ _id: foreignExpense }, { tempId: 'tmp-ajeno' });

      await createIncomes([incomeData(own, { linkedExpenseId: 'tmp-ajeno' })] as any, USER);

      expect((await IncomeModel.findOne().lean())?.linkedExpenseId).toBeNull();
      expect(await foreignExpenseRealAmount()).toBe(100);
    });

    it('ignora el _id que envía el cliente y no pisa un ingreso existente', async () => {
      const existing = await createIncomeDoc({
        amount: 50,
        category: foreign,
        userName: OTHER_USER,
      });

      await createIncomes([incomeData(own, { _id: existing._id })] as any, USER);

      expect(await IncomeModel.countDocuments()).toBe(2);
      expect(await IncomeModel.findById(existing._id).lean()).toMatchObject({
        amount: 50,
        auditable: { createdBy: OTHER_USER },
      });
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

    it('cambia a otra categoría propia y solo cambia los campos permitidos', async () => {
      const other = (await createCategory('Regalos'))._id;
      const income = await createIncomeDoc({ amount: 10, category: own });

      await updateIncome(
        income._id.toString(),
        incomeData(other, { description: 'Editado', _id: new Types.ObjectId(), extra: 'x' }),
        USER,
      );

      const stored = await IncomeModel.findById(income._id).lean();
      expect(stored?.description).toBe('Editado');
      expect(stored?.category.toString()).toBe(other.toString());
      expect(stored).not.toHaveProperty('extra');
    });
  });
});
