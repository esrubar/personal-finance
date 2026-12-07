import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { omitAuditable } from './auditableService';
import { createCategory } from '../category/categoryService';
import { CategoryModel } from '../category/categoryModel';
import { create as createCategoryBudget } from '../categoryBudget/categoryBudgetService';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { createExpense, createExpenses } from '../expense/expenseService';
import { ExpenseModel } from '../expense/expenseModel';
import { createIncome, createIncomes, updateIncome } from '../income/incomeService';
import { IncomeModel } from '../income/incomeModel';
import { createSavingProject } from '../savingProject/savingProjectService';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import {
  OTHER_USER,
  USER,
  createCategory as createCategoryDoc,
  createIncomeDoc,
} from '../../test/helpers';

/** Intento del cliente de poner los datos a nombre de otro usuario. */
const forged = {
  auditable: { createdBy: OTHER_USER, updatedBy: OTHER_USER },
  'auditable.createdBy': OTHER_USER,
  'auditable.updatedBy': OTHER_USER,
};

const ownAuditable = { auditable: { createdBy: USER, updatedBy: USER } };

describe('omitAuditable', () => {
  it('quita auditable y sus claves con punto sin modificar el original', () => {
    const data = { name: 'Comida', auditableNote: 'se queda', ...forged };

    expect(omitAuditable(data)).toEqual({ name: 'Comida', auditableNote: 'se queda' });
    expect(data).toHaveProperty('auditable');
  });
});

describe('las altas ignoran el auditable que envía el cliente', () => {
  const category = new Types.ObjectId().toString();
  const movement = { amount: 10, transactionDate: new Date(), ...forged };
  /** Las altas de gastos e ingresos exigen una categoría propia. */
  const ownCategory = async () => (await createCategoryDoc())._id.toString();

  it('createCategory', async () => {
    await createCategory({ name: 'Comida', ...forged }, USER);
    expect(await CategoryModel.findOne().lean()).toMatchObject(ownAuditable);
  });

  it('createSavingProject', async () => {
    await createSavingProject({ name: 'Coche', amount: 10, status: 'active', ...forged }, USER);
    expect(await SavingProjectModel.findOne().lean()).toMatchObject(ownAuditable);
  });

  it('createCategoryBudget', async () => {
    const budget = { categoryId: category, month: 1, year: 2026, budgetAmount: 100 };
    await createCategoryBudget({ ...budget, ...forged }, USER);
    expect(await CategoryBudgetModel.findOne().lean()).toMatchObject(ownAuditable);
  });

  it('createExpense', async () => {
    await createExpense({ ...movement, category: await ownCategory() }, USER);
    expect(await ExpenseModel.findOne().lean()).toMatchObject(ownAuditable);
  });

  it('createExpenses', async () => {
    const own = { _id: await ownCategory() };
    await createExpenses([{ ...movement, category: own }] as any, USER);
    expect(await ExpenseModel.findOne().lean()).toMatchObject(ownAuditable);
  });

  it('createIncome', async () => {
    await createIncome({ ...movement, category: await ownCategory() }, USER);
    expect(await IncomeModel.findOne().lean()).toMatchObject(ownAuditable);
  });

  it('createIncomes', async () => {
    const own = { _id: await ownCategory() };
    await createIncomes([{ ...movement, category: own }] as any, USER);
    expect(await IncomeModel.findOne().lean()).toMatchObject(ownAuditable);
  });
});

it('updateIncome ignora el auditable que envía el cliente', async () => {
  const income = await createIncomeDoc({ amount: 10, category: new Types.ObjectId() });

  await updateIncome(income._id.toString(), { amount: 20, ...forged }, USER);

  expect(await IncomeModel.findById(income._id).lean()).toMatchObject({
    amount: 20,
    ...ownAuditable,
  });
});
