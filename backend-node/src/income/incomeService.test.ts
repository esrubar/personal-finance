import { describe, expect, it } from 'vitest';
import { createIncomes, deleteIncome, getIncomes } from './incomeService';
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
      [
        { amount: 5, category: { _id: category._id.toString() }, linkedExpenseId: 'no-existe' },
      ] as any,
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

    await expect(deleteIncome(income._id.toString(), OTHER_USER)).rejects.toMatchObject({
      status: 403,
    });
    expect(await IncomeModel.countDocuments()).toBe(1);
  });
});

describe('getIncomes', () => {
  it('devuelve solo los ingresos del usuario del mes actual, con su categoría', async () => {
    const category = await createCategory('Nómina');
    await createIncomeDoc({ amount: 2000, category: category._id, description: 'Nómina' });
    await createIncomeDoc({ amount: 999, category: category._id, userName: OTHER_USER });
    await createIncomeDoc({
      amount: 50,
      category: category._id,
      transactionDate: new Date(2020, 0, 1, 12),
    });

    const result = await getIncomes({}, USER);

    expect(result.data).toEqual([
      expect.objectContaining({
        amount: 2000,
        category: expect.objectContaining({ name: 'Nómina' }),
      }),
    ]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
    expect(result.summary).toEqual({ periodTotal: 2000, filteredTotal: 2000 });
  });

  it('filtra por categoría y texto sin cambiar el total del periodo', async () => {
    const salary = await createCategory('Nómina');
    const refunds = await createCategory('Reembolsos');
    await createIncomeDoc({ amount: 2000, category: salary._id, description: 'Nómina' });
    await createIncomeDoc({ amount: 15, category: refunds._id, description: 'Bizum cena' });
    await createIncomeDoc({ amount: 10, category: refunds._id, description: 'Devolución' });

    const result = await getIncomes({ category: refunds._id.toString(), q: 'bizum' }, USER);

    expect(result.data.map((i: any) => i.description)).toEqual(['Bizum cena']);
    expect(result.summary).toEqual({ periodTotal: 2025, filteredTotal: 15 });
  });

  it('filtra por vinculación a un gasto', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 60, category: category._id });
    await createIncomeDoc({ amount: 20, category: category._id, linkedExpenseId: expense._id });
    await createIncomeDoc({ amount: 100, category: category._id });

    const only = await getIncomes({ linked: 'only' }, USER);
    const exclude = await getIncomes({ linked: 'exclude' }, USER);

    expect(only.data.map((i: any) => i.amount)).toEqual([20]);
    expect(exclude.data.map((i: any) => i.amount)).toEqual([100]);
  });

  it('pagina y rechaza parámetros no válidos', async () => {
    const category = await createCategory();
    for (let i = 1; i <= 3; i++) {
      await createIncomeDoc({ amount: i, category: category._id });
    }

    const result = await getIncomes({ page: '2', limit: '2' }, USER);

    expect(result.data).toHaveLength(1);
    expect(result.meta.totalPages).toBe(2);
    await expect(getIncomes({ linked: 'x' }, USER)).rejects.toMatchObject({ status: 400 });
  });
});
