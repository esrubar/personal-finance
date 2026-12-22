import { beforeEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createIncome, createIncomes, deleteIncome, updateIncome } from './incomeService';
import { IncomeModel } from './incomeModel';
import { createExpense } from '../expense/expenseService';
import { ExpenseModel } from '../expense/expenseModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import { getSavingProjectWithEntries } from '../savingProject/savingProjectService';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createSavingProject,
} from '../../test/helpers';

describe('ingresos vinculados a un gasto de un proyecto de ahorro', () => {
  let category: Types.ObjectId;
  let project: Types.ObjectId;
  let expense: Types.ObjectId;

  // Proyecto con 1000 € y un gasto de 100 €: el saldo empieza en 900 €
  beforeEach(async () => {
    category = (await createCategory())._id;
    project = (await createSavingProject(1000))._id;
    expense = (await addExpense(100))._id;
  });

  const addExpense = (amount: number) =>
    createExpense(
      {
        amount,
        category: category.toString(),
        projectId: project.toString(),
        transactionDate: new Date(),
      },
      USER,
    );

  const addIncome = (amount: number, linkedExpenseId: Types.ObjectId | null = expense) =>
    createIncome(
      {
        amount,
        category: category.toString(),
        linkedExpenseId: linkedExpenseId?.toString() ?? null,
        transactionDate: new Date(),
      },
      USER,
    );

  /** `realAmount` del gasto, saldo del proyecto y línea del gasto en la tabla del proyecto. */
  const state = async (id = expense) => ({
    realAmount: (await ExpenseModel.findById(id).lean())?.realAmount,
    balance: (await SavingProjectModel.findById(project).lean())?.amount,
    line: (await getSavingProjectWithEntries(project.toString(), USER)).savingEntries.find(
      (e) => e._id?.toString() === id.toString(),
    )?.amount,
  });

  it('vincular un ingreso de 50 baja el gasto a 50 y el proyecto solo resta 50', async () => {
    expect(await state()).toEqual({ realAmount: 100, balance: 900, line: -100 });

    await addIncome(50);

    expect(await state()).toEqual({ realAmount: 50, balance: 950, line: -50 });
    expect((await ExpenseModel.findById(expense))?.amount).toBe(100);
  });

  it('la importación en bloque ajusta el saldo con varios ingresos del mismo gasto', async () => {
    await createIncomes(
      [20, 30].map((amount) => ({
        amount,
        category: category.toString(),
        linkedExpenseId: expense.toString(),
      })),
      USER,
    );

    expect(await state()).toEqual({ realAmount: 50, balance: 950, line: -50 });
  });

  it('cambiar el importe del ingreso aplica la diferencia', async () => {
    const income = await addIncome(50);

    await updateIncome(income._id.toString(), { amount: 70 }, USER);

    expect(await state()).toEqual({ realAmount: 30, balance: 970, line: -30 });
  });

  it('editar otros campos conserva el vínculo y el saldo', async () => {
    const income = await addIncome(50);

    const updated = await updateIncome(income._id.toString(), { description: 'Bizum' }, USER);

    expect(updated.linkedExpenseId?.toString()).toBe(expense.toString());
    expect(updated.auditable).toMatchObject({ createdBy: USER.name, updatedBy: USER.name });
    expect(await state()).toEqual({ realAmount: 50, balance: 950, line: -50 });
  });

  it('quitar el vínculo devuelve el gasto a su importe', async () => {
    const income = await addIncome(50);

    await updateIncome(income._id.toString(), { linkedExpenseId: null }, USER);

    expect(await state()).toEqual({ realAmount: 100, balance: 900, line: -100 });
    expect((await IncomeModel.findById(income._id))?.linkedExpenseId).toBeNull();
  });

  it('mover el ingreso a otro gasto ajusta los dos', async () => {
    const other = (await addExpense(200))._id;
    const income = await addIncome(50);

    await updateIncome(income._id.toString(), { linkedExpenseId: other.toString() }, USER);

    expect((await state(expense)).realAmount).toBe(100);
    expect(await state(other)).toEqual({ realAmount: 150, balance: 750, line: -150 });
  });

  it('borrar el ingreso devuelve el gasto a su importe', async () => {
    const income = await addIncome(50);

    await deleteIncome(income._id.toString(), USER);

    expect(await state()).toEqual({ realAmount: 100, balance: 900, line: -100 });
  });

  it('no guarda el ingreso si el gasto es de otro usuario', async () => {
    const foreign = await createExpenseDoc({ amount: 80, category, user: OTHER_USER });

    await expect(addIncome(50, foreign._id)).rejects.toMatchObject({ status: 400 });

    expect(await IncomeModel.countDocuments()).toBe(0);
    expect((await ExpenseModel.findById(foreign._id))?.realAmount).toBe(80);
  });

  it('un ingreso sin vincular no cambia nada', async () => {
    await addIncome(50, null);

    expect(await state()).toEqual({ realAmount: 100, balance: 900, line: -100 });
  });
});
