import { describe, expect, it } from 'vitest';
import { createIncomes, deleteIncome } from './incomeService';
import { IncomeModel } from './incomeModel';
import { ExpenseModel } from '../expense/expenseModel';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
} from '../../test/helpers';

describe('createIncomes', () => {
  it('vincula ingresos por _id o por tempId y descuenta el realAmount del gasto', async () => {
    const category = await createCategory();
    const byId = await createExpenseDoc({ amount: 100, category: category._id });
    const byTempId = await createExpenseDoc({
      amount: 60,
      category: category._id,
      tempId: 'c3d1f0e2-7b1a-4c6e-9f00-123456789abc',
    });

    await createIncomes(
      [
        {
          amount: 25,
          category: { _id: category._id.toString() },
          linkedExpenseId: byId._id.toString(),
        },
        {
          amount: 10,
          category: { _id: category._id.toString() },
          linkedExpenseId: 'c3d1f0e2-7b1a-4c6e-9f00-123456789abc',
        },
      ] as any,
      USER,
    );

    const incomes = await IncomeModel.find().sort({ amount: -1 }).lean();
    expect(incomes.map((i) => i.linkedExpenseId?.toString())).toEqual([
      byId._id.toString(),
      byTempId._id.toString(),
    ]);
    expect((await ExpenseModel.findById(byId._id))?.realAmount).toBe(75);
    expect((await ExpenseModel.findById(byTempId._id))?.realAmount).toBe(50);
  });

  it('deja linkedExpenseId a null si el gasto no existe', async () => {
    const category = await createCategory();

    await createIncomes(
      [{ amount: 5, category: { _id: category._id.toString() }, linkedExpenseId: 'no-existe' }] as any,
      USER,
    );

    const income = await IncomeModel.findOne().lean();
    expect(income?.linkedExpenseId).toBeNull();
  });
});

describe('deleteIncome', () => {
  it('borra el ingreso y devuelve el importe al realAmount del gasto', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 100, category: category._id });
    await ExpenseModel.updateOne({ _id: expense._id }, { realAmount: 70 });
    const income = await createIncomeDoc({
      amount: 30,
      category: category._id,
      linkedExpenseId: expense._id,
    });

    await deleteIncome(income._id.toString(), USER);

    expect(await IncomeModel.countDocuments()).toBe(0);
    expect((await ExpenseModel.findById(expense._id))?.realAmount).toBe(100);
  });

  it('no permite borrar ingresos de otro usuario', async () => {
    const category = await createCategory();
    const income = await createIncomeDoc({ amount: 30, category: category._id });

    await expect(deleteIncome(income._id.toString(), OTHER_USER)).rejects.toThrow('permission');
    expect(await IncomeModel.countDocuments()).toBe(1);
  });
});
