import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { createExpenses, getFilteredExpenses } from './expenseService';
import { ExpenseModel } from './expenseModel';
import { SavingProjectModel } from '../savingProject/savingsProjectModel';
import {
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createSavingProject,
} from '../../test/helpers';

describe('createExpenses', () => {
  it('crea los gastos y descuenta su importe del proyecto de ahorro', async () => {
    const category = await createCategory();
    const project = await createSavingProject(1000);

    await createExpenses(
      [
        {
          amount: 200,
          description: 'Hotel',
          transactionDate: new Date(),
          category: { _id: category._id.toString() },
          savingProject: { _id: project._id.toString() },
        },
        {
          amount: 50,
          description: 'Cena',
          transactionDate: new Date(),
          category: { _id: category._id.toString() },
        },
      ] as any,
      USER,
    );

    const expenses = await ExpenseModel.find().sort({ amount: -1 }).lean();
    expect(expenses).toHaveLength(2);
    expect(expenses[0]).toMatchObject({ amount: 200, realAmount: 200 });
    expect(expenses[0].projectId?.toString()).toBe(project._id.toString());
    expect(expenses[1].projectId).toBeNull();
    expect(expenses[0].auditable.createdBy).toBe(USER);

    const updatedProject = await SavingProjectModel.findById(project._id).lean();
    expect(updatedProject?.amount).toBe(800);
  });

  it('rechaza un gasto sin categoría', async () => {
    await expect(
      createExpenses([{ amount: 10, category: { _id: '' } }] as any, USER),
    ).rejects.toThrow('posición 0');

    expect(await ExpenseModel.countDocuments()).toBe(0);
  });

  it('deshace la inserción si falla la actualización del proyecto (transacción)', async () => {
    const category = await createCategory();
    // Proyecto con un amount no numérico: el $inc fallará después de insertar los gastos
    const projectId = new Types.ObjectId();
    await SavingProjectModel.collection.insertOne({ _id: projectId, name: 'Roto', amount: 'x' });

    await expect(
      createExpenses(
        [
          {
            amount: 20,
            category: { _id: category._id.toString() },
            savingProject: { _id: projectId.toString() },
          },
        ] as any,
        USER,
      ),
    ).rejects.toThrow();

    expect(await ExpenseModel.countDocuments()).toBe(0);
  });
});

describe('getFilteredExpenses', () => {
  it('devuelve solo los gastos del usuario y resta los ingresos vinculados', async () => {
    const category = await createCategory();
    const expense = await createExpenseDoc({ amount: 100, category: category._id });
    await createIncomeDoc({ amount: 30, category: category._id, linkedExpenseId: expense._id });
    await createExpenseDoc({ amount: 999, category: category._id, userName: OTHER_USER });

    const result = await getFilteredExpenses({}, USER);

    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({ amount: 100, realAmount: 70 });
    expect(result.data[0].incomes).toHaveLength(1);
    expect(result).toMatchObject({ total: 1, totalAmount: 70, visibleAmount: 70 });
  });

  it('filtra por categoría', async () => {
    const food = await createCategory('Comida');
    const transport = await createCategory('Transporte');
    await createExpenseDoc({ amount: 10, category: food._id });
    await createExpenseDoc({ amount: 20, category: transport._id });

    const result = await getFilteredExpenses(
      { categoriesIds: [transport._id.toString()] },
      USER,
    );

    expect(result.data).toHaveLength(1);
    expect(result.data[0].category.name).toBe('Transporte');
    expect(result.visibleAmount).toBe(20);
    // El total del mes no depende del filtro
    expect(result.totalAmount).toBe(30);
  });

  it('no cuenta en los totales los gastos pagados con un proyecto de ahorro', async () => {
    const category = await createCategory();
    const project = await createSavingProject();
    await createExpenseDoc({ amount: 40, category: category._id });
    await createExpenseDoc({ amount: 500, category: category._id, projectId: project._id });

    const result = await getFilteredExpenses({}, USER);

    expect(result.total).toBe(2);
    expect(result.totalAmount).toBe(40);
  });
});
