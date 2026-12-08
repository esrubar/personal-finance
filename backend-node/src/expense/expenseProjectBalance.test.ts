import { beforeEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createExpense, deleteExpense, updateExpense } from './expenseService';
import { ExpenseModel } from './expenseModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import { getSavingProjectWithEntries } from '../savingProject/savingProjectService';
import {
  OTHER_USER,
  USER,
  createCategory,
  createIncomeDoc,
  createSavingProject,
} from '../../test/helpers';

const balance = async (id: Types.ObjectId) =>
  (await SavingProjectModel.findById(id).lean())?.amount;

describe('saldo del proyecto de ahorro al gestionar gastos', () => {
  let category: Types.ObjectId;
  let project: Types.ObjectId;

  beforeEach(async () => {
    category = (await createCategory())._id;
    project = (await createSavingProject(1000))._id;
  });

  /** Lo que envía ExpenseForm al crear, ya validado por `createExpenseSchema`. */
  const addExpense = (amount: number, projectId: Types.ObjectId | null = project) =>
    createExpense(
      {
        amount,
        category: category.toString(),
        projectId: projectId?.toString() ?? null,
        transactionDate: new Date(),
      },
      USER,
    );

  it('crear un gasto lo resta del saldo y aparece como línea del proyecto', async () => {
    await addExpense(100);

    expect(await balance(project)).toBe(900);
    const { savingEntries } = await getSavingProjectWithEntries(project.toString(), USER);
    expect(savingEntries.map((e) => e.amount)).toEqual([-100]);
  });

  it('crear un gasto sin proyecto no toca ningún saldo', async () => {
    await addExpense(100, null);

    expect(await balance(project)).toBe(1000);
  });

  it('no guarda el gasto si el proyecto es de otro usuario', async () => {
    const foreign = await createSavingProject(500, OTHER_USER);

    await expect(addExpense(100, foreign._id)).rejects.toMatchObject({ status: 400 });

    expect(await ExpenseModel.countDocuments()).toBe(0);
    expect(await balance(foreign._id)).toBe(500);
  });

  it('cambiar el importe recalcula realAmount con los ingresos vinculados y ajusta el saldo', async () => {
    const expense = await addExpense(100);
    await createIncomeDoc({ amount: 30, category, linkedExpenseId: expense._id });

    const updated = await updateExpense(expense._id.toString(), { amount: 150 }, USER);

    expect(updated.realAmount).toBe(120);
    expect(await balance(project)).toBe(880);
  });

  it('editar otros campos conserva el proyecto y no cambia el saldo', async () => {
    const expense = await addExpense(100);

    const updated = await updateExpense(expense._id.toString(), { description: 'Hotel' }, USER);

    expect(updated.projectId?.toString()).toBe(project.toString());
    expect(await balance(project)).toBe(900);
  });

  it('cambiar de proyecto devuelve el dinero al anterior y lo resta del nuevo', async () => {
    const other = (await createSavingProject(500))._id;
    const expense = await addExpense(100);

    await updateExpense(expense._id.toString(), { projectId: other.toString(), amount: 80 }, USER);

    expect(await balance(project)).toBe(1000);
    expect(await balance(other)).toBe(420);
  });

  it('quitar y volver a poner el proyecto actualiza el saldo', async () => {
    const expense = await addExpense(100);

    await updateExpense(expense._id.toString(), { projectId: null }, USER);
    expect(await balance(project)).toBe(1000);

    await updateExpense(expense._id.toString(), { projectId: project.toString() }, USER);
    expect(await balance(project)).toBe(900);
  });

  it('si el proyecto nuevo no existe no cambia nada', async () => {
    const expense = await addExpense(100);

    await expect(
      updateExpense(
        expense._id.toString(),
        { amount: 50, projectId: new Types.ObjectId().toString() },
        USER,
      ),
    ).rejects.toMatchObject({ status: 400 });

    expect((await ExpenseModel.findById(expense._id))?.amount).toBe(100);
    expect(await balance(project)).toBe(900);
  });

  it('se puede editar un gasto cuyo proyecto ya se borró', async () => {
    const expense = await addExpense(100);
    await SavingProjectModel.deleteOne({ _id: project });

    const updated = await updateExpense(expense._id.toString(), { amount: 50 }, USER);

    expect(updated.realAmount).toBe(50);
  });

  it('borrar el gasto devuelve el dinero al proyecto', async () => {
    const expense = await addExpense(100);

    await deleteExpense(expense._id.toString(), USER);

    expect(await balance(project)).toBe(1000);
  });

  it('no acumula errores de coma flotante en el saldo', async () => {
    for (const amount of [0.1, 0.2, 33.33]) await addExpense(amount);

    expect(await balance(project)).toBe(966.37);
  });
});
