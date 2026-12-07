import { afterEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import {
  createExpenses,
  getExpensesByDescription,
  getFilteredExpenses,
  getMensualExpenses,
  getTotalAmountForMonth,
} from './expenseService';
import { ExpenseModel } from './expenseModel';
import { createAuditable } from '../auditable/auditableService';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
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
    // Proyecto propio con un amount no numérico: la suma fallará después de insertar los gastos
    const projectId = new Types.ObjectId();
    await SavingProjectModel.collection.insertOne({
      _id: projectId,
      name: 'Roto',
      amount: 'x',
      auditable: createAuditable(USER),
    });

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
    ).rejects.toMatchObject({ name: expect.stringMatching(/^Mongo/) });

    expect(await ExpenseModel.countDocuments()).toBe(0);
  });

  it('descuenta varios gastos del mismo proyecto sin acumular decimales', async () => {
    const category = { _id: (await createCategory())._id.toString() };
    const project = await createSavingProject(1);
    const savingProject = { _id: project._id.toString() };

    await createExpenses(
      [
        { amount: 0.1, category, savingProject },
        { amount: 0.2, category, savingProject },
      ] as any,
      USER,
    );

    expect((await SavingProjectModel.findById(project._id).lean())?.amount).toBe(0.7);
  });

  it.each([
    ['es de otro usuario', async () => (await createSavingProject(500, OTHER_USER))._id],
    ['no existe', async () => new Types.ObjectId()],
  ])('no guarda ningún gasto si un proyecto %s', async (_case, getProjectId) => {
    const category = { _id: (await createCategory())._id.toString() };
    const own = await createSavingProject(1000);
    const invalidId = await getProjectId();
    const before = await SavingProjectModel.find().sort({ _id: 1 }).lean();

    const error = await createExpenses(
      [
        { amount: 10, category },
        { amount: 20, category, savingProject: { _id: own._id.toString() } },
        { amount: 30, category, savingProject: { _id: invalidId.toString() } },
      ] as any,
      USER,
    ).catch((e) => e);

    expect(await SavingProjectModel.find().sort({ _id: 1 }).lean()).toEqual(before);
    expect(await ExpenseModel.countDocuments()).toBe(0);
    expect(error).toMatchObject({ status: 400 });
  });

  it('ignora el auditable que envía el cliente', async () => {
    const category = { _id: (await createCategory())._id.toString() };

    await createExpenses(
      [
        {
          amount: 10,
          category,
          auditable: { createdBy: OTHER_USER },
          'auditable.createdBy': OTHER_USER,
        },
      ] as any,
      USER,
    );

    expect((await ExpenseModel.findOne().lean())?.auditable.createdBy).toBe(USER);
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
    expect(result.data[0]).toMatchObject({
      amount: 100,
      realAmount: 70,
      category: { name: 'Comida' },
    });
    expect(result.data[0].incomes).toEqual([
      expect.objectContaining({ amount: 30, linkedExpenseId: expense._id.toString() }),
    ]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
    expect(result.summary).toEqual({ periodTotal: 70, filteredTotal: 70, projectTotal: 0 });
  });

  it('filtra por varias categorías sin cambiar el total del periodo', async () => {
    const food = await createCategory('Comida');
    const transport = await createCategory('Transporte');
    const leisure = await createCategory('Ocio');
    await createExpenseDoc({ amount: 10, category: food._id });
    await createExpenseDoc({ amount: 20, category: transport._id });
    await createExpenseDoc({ amount: 40, category: leisure._id });

    const result = await getFilteredExpenses(
      { category: [transport._id.toString(), leisure._id.toString()] },
      USER,
    );

    expect(result.data.map((e) => e.category.name).sort()).toEqual(['Ocio', 'Transporte']);
    expect(result.summary).toMatchObject({ filteredTotal: 60, periodTotal: 70 });
  });

  it('busca por descripción', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, description: 'Mercadona' });
    await createExpenseDoc({ amount: 20, category: category._id, description: 'Gasolina' });

    const result = await getFilteredExpenses({ q: 'merca' }, USER);

    expect(result.data.map((e) => e.description)).toEqual(['Mercadona']);
    expect(result.summary.filteredTotal).toBe(10);
  });

  it('filtra por rango de fechas y devuelve el rango aplicado', async () => {
    const category = await createCategory();
    await createExpenseDoc({
      amount: 10,
      category: category._id,
      transactionDate: new Date(2025, 0, 15, 12),
    });
    await createExpenseDoc({
      amount: 20,
      category: category._id,
      transactionDate: new Date(2025, 5, 15, 12),
    });

    const result = await getFilteredExpenses({ from: '2025-01-01', to: '2025-03-31' }, USER);

    expect(result.data.map((e) => e.amount)).toEqual([10]);
    expect(result.range).toEqual({ from: '2025-01-01', to: '2025-03-31' });
    expect(result.summary.periodTotal).toBe(10);
  });

  it('respeta page y limit', async () => {
    const category = await createCategory();
    for (let i = 1; i <= 3; i++) {
      await createExpenseDoc({ amount: i, category: category._id });
    }

    const result = await getFilteredExpenses({ page: '2', limit: '2' }, USER);

    expect(result.data).toHaveLength(1);
    expect(result.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  describe('gastos pagados con un proyecto de ahorro', () => {
    const setup = async () => {
      const category = await createCategory();
      const project = await createSavingProject();
      await createExpenseDoc({ amount: 40, category: category._id });
      await createExpenseDoc({ amount: 500, category: category._id, projectId: project._id });
    };

    it('devuelve categoría y proyecto con _id, como los espera el formulario de edición', async () => {
      const category = await createCategory();
      const project = await createSavingProject();
      await createExpenseDoc({ amount: 500, category: category._id, projectId: project._id });

      const [expense] = (await getFilteredExpenses({}, USER)).data;

      expect(expense.category).toEqual({ _id: category._id, name: 'Comida' });
      expect(expense.savingProject).toEqual({
        _id: project._id,
        name: 'Vacaciones',
        amount: project.amount,
      });
    });

    it('project=all: los lista pero no cuentan como gasto real', async () => {
      await setup();

      const result = await getFilteredExpenses({}, USER);

      expect(result.meta.total).toBe(2);
      expect(result.data.find((e) => e.amount === 500)?.savingProject).toMatchObject({
        name: 'Vacaciones',
      });
      expect(result.summary).toEqual({ periodTotal: 40, filteredTotal: 40, projectTotal: 500 });
    });

    it('projectTotal resta los ingresos vinculados', async () => {
      const category = await createCategory();
      const project = await createSavingProject();
      const expense = await createExpenseDoc({
        amount: 100,
        category: category._id,
        projectId: project._id,
      });
      await createIncomeDoc({ amount: 50, category: category._id, linkedExpenseId: expense._id });

      const result = await getFilteredExpenses({}, USER);

      expect(result.summary).toEqual({ periodTotal: 0, filteredTotal: 0, projectTotal: 50 });
    });

    it('project=only: solo los de proyecto', async () => {
      await setup();

      const result = await getFilteredExpenses({ project: 'only' }, USER);

      expect(result.data.map((e) => e.amount)).toEqual([500]);
      expect(result.summary).toEqual({ periodTotal: 40, filteredTotal: 0, projectTotal: 500 });
    });

    it('project=exclude: sin los de proyecto', async () => {
      await setup();

      const result = await getFilteredExpenses({ project: 'exclude' }, USER);

      expect(result.data.map((e) => e.amount)).toEqual([40]);
      expect(result.summary).toEqual({ periodTotal: 40, filteredTotal: 40, projectTotal: 0 });
    });
  });

  it('rechaza parámetros no válidos con un 400', async () => {
    await expect(getFilteredExpenses({ project: 'todos' }, USER)).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe('totales del mes', () => {
  it('suman realAmount, no el importe original', async () => {
    const category = await createCategory();
    const date = new Date(2025, 4, 15, 12);
    const expense = await createExpenseDoc({
      amount: 100,
      category: category._id,
      transactionDate: date,
    });
    await ExpenseModel.updateOne({ _id: expense._id }, { realAmount: 50 });
    await createExpenseDoc({ amount: 20, category: category._id, transactionDate: date });

    const byCategory = await getMensualExpenses(5, 2025, USER);

    expect(byCategory).toEqual([
      { categoryId: category._id, categoryName: 'Comida', totalAmount: 70 },
    ]);
    expect(await getTotalAmountForMonth(2025, 5)).toBe(70);
  });
});

describe('getMensualExpenses en enero', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('devuelve los gastos de enero y no los del mes actual', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 15));
    const category = (await createCategory())._id;
    await createExpenseDoc({ amount: 10, category, transactionDate: new Date(2026, 0, 20) });
    await createExpenseDoc({ amount: 99, category, transactionDate: new Date(2026, 5, 10) });

    const result = await getMensualExpenses(1, 2026, USER);

    expect(result).toMatchObject([{ categoryName: 'Comida', totalAmount: 10 }]);
  });
});

describe('getExpensesByDescription', () => {
  const descriptionsOf = (expenses: { description?: string }[]) =>
    expenses.map((e) => e.description).sort();

  it('busca sin distinguir mayúsculas y solo entre los gastos del usuario', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, description: 'Cena en casa' });
    await createExpenseDoc({ amount: 20, category: category._id, description: 'Gasolina' });
    await createExpenseDoc({
      amount: 30,
      category: category._id,
      description: 'Cena de otro',
      userName: OTHER_USER,
    });

    const expenses = await getExpensesByDescription('cena', USER);

    expect(descriptionsOf(expenses)).toEqual(['Cena en casa']);
  });

  it('busca los caracteres especiales de forma literal', async () => {
    const category = await createCategory();
    await createExpenseDoc({ amount: 10, category: category._id, description: 'Cena' });
    await createExpenseDoc({ amount: 20, category: category._id, description: 'Pago .* raro' });
    await createExpenseDoc({
      amount: 30,
      category: category._id,
      description: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaab',
    });
    await createExpenseDoc({ amount: 40, category: category._id, description: 'Nota (a+)+' });

    expect(descriptionsOf(await getExpensesByDescription('.*', USER))).toEqual(['Pago .* raro']);
    expect(descriptionsOf(await getExpensesByDescription('(a+)+', USER))).toEqual(['Nota (a+)+']);
    expect(await getExpensesByDescription('[', USER)).toEqual([]);
  });

  it('rechaza una búsqueda demasiado larga', async () => {
    await expect(getExpensesByDescription('a'.repeat(101), USER)).rejects.toThrow(
      'La búsqueda no puede superar 100 caracteres',
    );
  });
});
