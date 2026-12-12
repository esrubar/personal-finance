import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import app from '../src/app';
import { createAuditable } from '../src/auditable/auditableService';
import { CategoryModel } from '../src/category/categoryModel';
import { CategoryType } from '../src/category/categoryDTO';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { SavingEntryModel } from '../src/savingEntry/savingEntryModel';
import { SavingProjectModel } from '../src/savingProject/savingProjectModel';
import {
  day,
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createSavingProject,
} from './helpers';
import { SERVER_TIME_ZONES, useServerTimeZone } from './timezone';

describe('GET /api/overview?month=&year=', () => {
  it('devuelve las cifras del mes indicado', async () => {
    const category = await createCategory();
    // Solo cuentan los gastos de categorías de tipo gasto
    await CategoryModel.updateOne({ _id: category._id }, { type: CategoryType.EXPENSE });
    await createExpenseDoc({
      amount: 40,
      category: category._id,
      transactionDate: day('2026-05-15'),
    });

    const res = await request(app)
      .get('/api/overview')
      .query({ month: 5, year: 2026 })
      .set('Cookie', authCookie());

    expect(res.status).toBe(200);
    expect(res.body.stats).toMatchObject({ expenses: 40, income: 0 });
  });

  it('incluye en la comparativa el nombre de una categoría con presupuesto y sin gastos', async () => {
    const category = await createCategory('Ocio');
    await CategoryModel.updateOne({ _id: category._id }, { type: CategoryType.EXPENSE });
    await CategoryBudgetModel.create({
      categoryId: category._id.toString(),
      month: 5,
      year: 2026,
      budgetAmount: 100,
      auditable: createAuditable(USER),
    });

    const res = await request(app)
      .get('/api/overview')
      .query({ month: 5, year: 2026 })
      .set('Cookie', authCookie());

    expect(res.status).toBe(200);
    expect(res.body.monthlyComparison.comparison).toEqual([
      { categoryName: 'Ocio', spentAmount: 0, budgetAmount: 100 },
    ]);
  });

  describe('presupuestos: solo cuentan los de categorías calculables de tipo gasto', () => {
    const createBudget = (categoryId: string, budgetAmount: number) =>
      CategoryBudgetModel.create({
        categoryId,
        month: 5,
        year: 2026,
        budgetAmount,
        auditable: createAuditable(USER),
      });

    const createCategoryWith = async (
      name: string,
      fields: { type: CategoryType; isCalculable: boolean },
    ) => {
      const category = await createCategory(name);
      await CategoryModel.updateOne({ _id: category._id }, fields);
      return category;
    };

    const getOverview = () =>
      request(app).get('/api/overview').query({ month: 5, year: 2026 }).set('Cookie', authCookie());

    it('ignora el presupuesto de una categoría de gasto no calculable', async () => {
      const ocio = await createCategoryWith('Ocio', {
        type: CategoryType.EXPENSE,
        isCalculable: true,
      });
      const devoluciones = await createCategoryWith('Devoluciones', {
        type: CategoryType.EXPENSE,
        isCalculable: false,
      });
      await createBudget(ocio._id.toString(), 100);
      await createBudget(devoluciones._id.toString(), 50);
      await createExpenseDoc({
        amount: 30,
        category: devoluciones._id,
        transactionDate: day('2026-05-10'),
      });

      const res = await getOverview();

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ expenses: 0, budget: 100 });
      expect(res.body.monthlyComparison.comparison).toEqual([
        { categoryName: 'Ocio', spentAmount: 0, budgetAmount: 100 },
      ]);
    });

    it('ignora el presupuesto de una categoría de tipo ingreso', async () => {
      const nomina = await createCategoryWith('Nómina', {
        type: CategoryType.INCOME,
        isCalculable: true,
      });
      await createBudget(nomina._id.toString(), 2000);

      const res = await getOverview();

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ budget: 0 });
      expect(res.body.monthlyComparison.comparison).toEqual([]);
    });

    it('ignora el presupuesto de una categoría que ya no existe', async () => {
      const borrada = await createCategoryWith('Borrada', {
        type: CategoryType.EXPENSE,
        isCalculable: true,
      });
      await createBudget(borrada._id.toString(), 80);
      await CategoryModel.deleteOne({ _id: borrada._id });

      const res = await getOverview();

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ budget: 0 });
      expect(res.body.monthlyComparison.comparison).toEqual([]);
    });
  });

  describe.each(SERVER_TIME_ZONES)('un movimiento del día 1 con el servidor en %s', (zone) => {
    // El bug de producción: en Vercel (UTC) la medianoche del 1 de mayo en Madrid es aún 30 de
    // abril, así que el movimiento contaba en el mes anterior
    useServerTimeZone(zone);

    const setUp = async (transactionDate: string) => {
      const comida = await createCategory('Comida');
      await CategoryModel.updateOne({ _id: comida._id }, { type: CategoryType.EXPENSE });
      const nomina = await createCategory('Nómina');
      await CategoryModel.updateOne({ _id: nomina._id }, { type: CategoryType.INCOME });
      const expense = await request(app)
        .post('/api/expenses')
        .set('Cookie', authCookie())
        .send({ amount: 40, category: comida._id.toString(), transactionDate });
      const income = await request(app)
        .post('/api/incomes')
        .set('Cookie', authCookie())
        .send({ amount: 1000, category: nomina._id.toString(), transactionDate });
      expect([expense.status, income.status]).toEqual([201, 201]);
      return expense.body;
    };

    it.each([
      ['solo el día', '2026-05-01'],
      ['la medianoche en Madrid (clientes antiguos)', '2026-04-30T22:00:00.000Z'],
      ['las 00:30 en Madrid', '2026-04-30T22:30:00.000Z'],
    ])('lo guarda sin hora y lo cuenta en su mes: %s', async (_, transactionDate) => {
      const expense = await setUp(transactionDate);
      expect(expense.transactionDate).toBe('2026-05-01T00:00:00.000Z');

      const res = await request(app)
        .get('/api/overview')
        .query({ month: 5, year: 2026 })
        .set('Cookie', authCookie());

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ expenses: 40, income: 1000 });
      const nonZero = res.body.evolution.filter((e: { value: number }) => e.value !== 0);
      expect(nonZero).toEqual([
        { month: 'May', type: 'income', value: 1000 },
        { month: 'May', type: 'expense', value: 40 },
      ]);

      const list = await request(app)
        .get('/api/expenses')
        .query({ from: '2026-05-01', to: '2026-05-31' })
        .set('Cookie', authCookie());
      expect(list.body.data).toHaveLength(1);
      const april = await request(app)
        .get('/api/expenses')
        .query({ from: '2026-04-01', to: '2026-04-30' })
        .set('Cookie', authCookie());
      expect(april.body.data).toHaveLength(0);
    });
  });

  describe('ahorro, fondos para gastos y gasto desde ahorros', () => {
    const getOverview = () =>
      request(app).get('/api/overview').query({ month: 5, year: 2026 }).set('Cookie', authCookie());

    const createProject = async (name: string, kind?: 'saving' | 'provision', userName = USER) => {
      const project = await createSavingProject(0, userName);
      await SavingProjectModel.updateOne({ _id: project._id }, { name });
      if (kind) await SavingProjectModel.updateOne({ _id: project._id }, { kind });
      // Proyecto anterior al campo `kind`: se quita el valor por defecto
      else
        await SavingProjectModel.collection.updateOne(
          { _id: project._id },
          { $unset: { kind: '' } },
        );
      return project;
    };

    const contribute = (projectId: Types.ObjectId, amount: number, date: Date, userName = USER) =>
      SavingEntryModel.create({ projectId, amount, date, auditable: createAuditable(userName) });

    const createExpenseCategory = async (name: string, isCalculable = true) => {
      const category = await createCategory(name);
      await CategoryModel.updateOne(
        { _id: category._id },
        { type: CategoryType.EXPENSE, isCalculable },
      );
      return category;
    };

    it('separa las aportaciones a proyectos de ahorro de las de fondos para gastos', async () => {
      const viaje = await createProject('Viaje', 'saving');
      const antiguo = await createProject('Antiguo');
      const fijos = await createProject('Fijos piso', 'provision');
      await contribute(viaje._id, 300, day('2026-05-01'));
      await contribute(antiguo._id, 50, day('2026-05-02'));
      await contribute(fijos._id, 200, day('2026-05-01'));
      // Fuera del mes o de otro usuario: no cuentan
      await contribute(viaje._id, 1000, day('2026-06-01'));
      const ajeno = await createProject('Ajeno', 'provision', OTHER_USER);
      await contribute(ajeno._id, 999, day('2026-05-01'), OTHER_USER);

      const res = await getOverview();

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ savings: 350, provisions: 200 });
    });

    it('cuenta como gasto desde ahorros solo lo pagado desde proyectos de ahorro', async () => {
      const hogar = await createExpenseCategory('Hogar');
      const luz = await createExpenseCategory('Luz');
      const ajustes = await createExpenseCategory('Ajustes', false);
      const casa = await createProject('Amueblar casa', 'saving');
      const fijos = await createProject('Fijos piso', 'provision');
      const may = day('2026-05-10');

      await createExpenseDoc({
        amount: 900,
        category: hogar._id,
        projectId: casa._id,
        transactionDate: may,
      });
      await createExpenseDoc({
        amount: 100,
        category: hogar._id,
        projectId: casa._id,
        transactionDate: may,
      });
      // Pagado desde un fondo para gastos: ya se contó al apartar el dinero
      await createExpenseDoc({
        amount: 80,
        category: luz._id,
        projectId: fijos._id,
        transactionDate: may,
      });
      // Categoría no calculable: no cuenta
      await createExpenseDoc({
        amount: 30,
        category: ajustes._id,
        projectId: casa._id,
        transactionDate: may,
      });
      // Gasto normal: cuenta en los gastos del mes, no en el gasto desde ahorros
      await createExpenseDoc({ amount: 40, category: hogar._id, transactionDate: may });

      const res = await getOverview();

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ expenses: 40, spentFromSavings: 1000 });
      expect(res.body.spentFromSavingsDetail).toEqual([
        { projectName: 'Amueblar casa', categoryName: 'Hogar', amount: 1000 },
      ]);
    });

    it('incluye en la evolución las aportaciones de cada mes a ahorro y a fondos para gastos', async () => {
      const viaje = await createProject('Viaje', 'saving');
      const antiguo = await createProject('Antiguo');
      const fijos = await createProject('Fijos piso', 'provision');
      await contribute(viaje._id, 300, day('2026-04-10'));
      await contribute(antiguo._id, 50, day('2026-05-02'));
      await contribute(fijos._id, 200, day('2026-05-01'));
      // De otro año o de otro usuario: no cuentan
      await contribute(viaje._id, 1000, day('2025-05-01'));
      const ajeno = await createProject('Ajeno', 'saving', OTHER_USER);
      await contribute(ajeno._id, 999, day('2026-05-01'), OTHER_USER);

      const res = await getOverview();

      expect(res.status).toBe(200);
      const nonZero = res.body.evolution.filter((e: { value: number }) => e.value !== 0);
      expect(nonZero).toEqual([
        { month: 'May', type: 'provision', value: 200 },
        { month: 'Abr', type: 'saving', value: 300 },
        { month: 'May', type: 'saving', value: 50 },
      ]);
      expect(res.body.evolution).toHaveLength(48);
    });

    it('devuelve ceros y un desglose vacío si no hay movimientos', async () => {
      const res = await getOverview();

      expect(res.status).toBe(200);
      expect(res.body.stats).toMatchObject({ savings: 0, provisions: 0, spentFromSavings: 0 });
      expect(res.body.spentFromSavingsDetail).toEqual([]);
    });
  });

  describe('cifras del mes anterior', () => {
    const expenseCategory = async () => {
      const category = await createCategory('Comida');
      await CategoryModel.updateOne({ _id: category._id }, { type: CategoryType.EXPENSE });
      return category;
    };
    const incomeCategory = async () => {
      const category = await createCategory('Nómina');
      await CategoryModel.updateOne({ _id: category._id }, { type: CategoryType.INCOME });
      return category;
    };
    const getOverview = (month: number, year: number) =>
      request(app).get('/api/overview').query({ month, year }).set('Cookie', authCookie());

    it('devuelve ingresos, gastos y aportaciones del mes anterior', async () => {
      const comida = await expenseCategory();
      const nomina = await incomeCategory();
      const viaje = await createSavingProject(0);
      const fijos = await createSavingProject(0);
      await SavingProjectModel.updateOne({ _id: fijos._id }, { kind: 'provision' });
      // Abril: mes anterior
      await createExpenseDoc({
        amount: 40,
        category: comida._id,
        transactionDate: day('2026-04-10'),
      });
      await createIncomeDoc({
        amount: 2000,
        category: nomina._id,
        transactionDate: day('2026-04-01'),
      });
      await SavingEntryModel.create({
        projectId: viaje._id,
        amount: 300,
        date: day('2026-04-03'),
        auditable: createAuditable(USER),
      });
      await SavingEntryModel.create({
        projectId: fijos._id,
        amount: 100,
        date: day('2026-04-03'),
        auditable: createAuditable(USER),
      });
      // Mayo: mes seleccionado, no cuenta en el anterior
      await createExpenseDoc({
        amount: 70,
        category: comida._id,
        transactionDate: day('2026-05-10'),
      });

      const res = await getOverview(5, 2026);

      expect(res.status).toBe(200);
      expect(res.body.previousStats).toEqual({
        income: 2000,
        expenses: 40,
        savings: 300,
        provisions: 100,
      });
      expect(res.body.stats).toMatchObject({ expenses: 70, income: 0 });
    });

    it('en enero compara con diciembre del año anterior', async () => {
      const comida = await expenseCategory();
      await createExpenseDoc({
        amount: 25,
        category: comida._id,
        transactionDate: day('2025-12-20'),
      });

      const res = await getOverview(1, 2026);

      expect(res.body.previousStats).toMatchObject({ expenses: 25 });
    });

    it('devuelve ceros si el mes anterior no tiene movimientos', async () => {
      const res = await getOverview(5, 2026);

      expect(res.body.previousStats).toEqual({ income: 0, expenses: 0, savings: 0, provisions: 0 });
    });
  });

  describe('evolución del saldo ahorrado', () => {
    const getOverview = (month: number, year: number) =>
      request(app).get('/api/overview').query({ month, year }).set('Cookie', authCookie());
    const contribute = (projectId: Types.ObjectId, amount: number, date: Date, userName = USER) =>
      SavingEntryModel.create({ projectId, amount, date, auditable: createAuditable(userName) });
    const balances = (res: request.Response) =>
      res.body.savingsHistory.map((p: { balance: number }) => p.balance);

    it('reconstruye el saldo al final de cada uno de los 12 meses hasta el seleccionado', async () => {
      const viaje = await createSavingProject(1000);
      const category = await createCategory();
      await contribute(viaje._id, 300, day('2026-03-03'));
      await contribute(viaje._id, 200, day('2026-05-10'));
      // Posterior al mes seleccionado: no estaba en junio
      await contribute(viaje._id, 500, day('2026-07-01'));
      // Gasto pagado desde el proyecto en abril: antes de pagarlo había 150 € más
      await createExpenseDoc({
        amount: 150,
        category: category._id,
        projectId: viaje._id,
        transactionDate: day('2026-04-20'),
      });

      const res = await getOverview(6, 2026);

      expect(res.status).toBe(200);
      expect(res.body.savingsHistory).toHaveLength(12);
      expect(res.body.savingsHistory[0]).toEqual({
        month: 'Jul',
        monthNumber: 7,
        year: 2025,
        balance: 150,
      });
      expect(res.body.savingsHistory[11]).toMatchObject({ month: 'Jun', year: 2026 });
      // Jul 2025 … Feb 2026: 150 · Mar: 450 · Abr: 300 · May y Jun: 500
      expect(balances(res)).toEqual([150, 150, 150, 150, 150, 150, 150, 150, 450, 300, 500, 500]);
    });

    it('no cuenta los fondos para gastos ni los proyectos de otro usuario', async () => {
      const viaje = await createSavingProject(400);
      const fijos = await createSavingProject(900);
      await SavingProjectModel.updateOne({ _id: fijos._id }, { kind: 'provision' });
      await contribute(fijos._id, 100, day('2026-05-01'));
      const ajeno = await createSavingProject(5000, OTHER_USER);
      await contribute(ajeno._id, 100, day('2026-05-01'), OTHER_USER);
      await contribute(viaje._id, 100, day('2026-05-01'));

      const res = await getOverview(6, 2026);

      expect(balances(res).slice(-3)).toEqual([300, 400, 400]);
    });

    it('si el mes seleccionado es futuro termina en el mes actual', async () => {
      await createSavingProject(250);
      const today = new Date();

      const res = await getOverview(1, today.getFullYear() + 2);

      const last = res.body.savingsHistory[11];
      expect(last).toMatchObject({ monthNumber: today.getMonth() + 1, year: today.getFullYear() });
      expect(last.balance).toBe(250);
    });

    it('devuelve 12 meses a 0 si no hay proyectos de ahorro', async () => {
      const res = await getOverview(6, 2026);

      expect(balances(res)).toEqual(Array(12).fill(0));
    });
  });

  it.each([
    ['?month=13&year=2026', 'El mes debe estar entre 1 y 12'],
    ['?month=5&year=abc', 'El año no es válido'],
    ['', 'El mes debe estar entre 1 y 12. El año no es válido'],
  ])('responde 400 con la query %j', async (query, message) => {
    const res = await request(app).get(`/api/overview${query}`).set('Cookie', authCookie());

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message });
  });

  it('pide sesión', async () => {
    const res = await request(app).get('/api/overview?month=5&year=2026');

    expect(res.status).toBe(401);
  });
});

describe('GET /api/overview/stats?month=&year=', () => {
  const getTotals = (month = 5, year = 2026, userName = USER) =>
    request(app)
      .get('/api/overview/stats')
      .query({ month, year })
      .set('Cookie', authCookie(userName));

  const createCategoryWith = async (
    name: string,
    type: CategoryType,
    isCalculable = true,
    userName = USER,
  ) => {
    const category = await createCategory(name, userName);
    await CategoryModel.updateOne({ _id: category._id }, { type, isCalculable });
    return category;
  };

  it('devuelve los totales del mes y los gastos por categoría', async () => {
    const comida = await createCategoryWith('Comida', CategoryType.EXPENSE);
    const ocio = await createCategoryWith('Ocio', CategoryType.EXPENSE);
    const nomina = await createCategoryWith('Nómina', CategoryType.INCOME);
    const may = day('2026-05-10');
    // Varios gastos de la misma categoría se suman
    await createExpenseDoc({ amount: 40, category: comida._id, transactionDate: may });
    await createExpenseDoc({ amount: 10.5, category: comida._id, transactionDate: may });
    await createExpenseDoc({ amount: 20, category: ocio._id, transactionDate: may });
    await createIncomeDoc({ amount: 1500, category: nomina._id, transactionDate: may });
    await createIncomeDoc({ amount: 100, category: nomina._id, transactionDate: may });
    const viaje = await createSavingProject(0);
    const fijos = await createSavingProject(0);
    await SavingProjectModel.updateOne({ _id: fijos._id }, { kind: 'provision' });
    await SavingEntryModel.create([
      { projectId: viaje._id, amount: 300, date: may, auditable: createAuditable(USER) },
      { projectId: fijos._id, amount: 200, date: may, auditable: createAuditable(USER) },
    ]);

    const res = await getTotals();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      income: 1600,
      expenses: 70.5,
      savings: 300,
      provisions: 200,
      expensesByCategory: expect.any(Array),
    });
    // El orden de las categorías no está garantizado
    expect(res.body.expensesByCategory).toHaveLength(2);
    expect(res.body.expensesByCategory).toEqual(
      expect.arrayContaining([
        { categoryId: comida._id.toString(), amount: 50.5 },
        { categoryId: ocio._id.toString(), amount: 20 },
      ]),
    );
  });

  it('no cuenta categorías no calculables, de otro tipo o borradas, ni otros meses o usuarios', async () => {
    const comida = await createCategoryWith('Comida', CategoryType.EXPENSE);
    const ajustes = await createCategoryWith('Ajustes', CategoryType.EXPENSE, false);
    const nomina = await createCategoryWith('Nómina', CategoryType.INCOME);
    const traspaso = await createCategoryWith('Traspaso', CategoryType.INCOME, false);
    const borrada = await createCategoryWith('Borrada', CategoryType.EXPENSE);
    const ajena = await createCategoryWith('Comida', CategoryType.EXPENSE, true, OTHER_USER);
    const may = day('2026-05-10');
    await createExpenseDoc({ amount: 40, category: comida._id, transactionDate: may });
    await createExpenseDoc({ amount: 500, category: ajustes._id, transactionDate: may });
    // Un gasto en una categoría de ingreso no es un gasto
    await createExpenseDoc({ amount: 7, category: nomina._id, transactionDate: may });
    await createExpenseDoc({ amount: 60, category: borrada._id, transactionDate: may });
    await CategoryModel.deleteOne({ _id: borrada._id });
    // Pagado desde un proyecto de ahorro: no es gasto del sueldo
    const viaje = await createSavingProject(0);
    await createExpenseDoc({
      amount: 80,
      category: comida._id,
      projectId: viaje._id,
      transactionDate: may,
    });
    await createExpenseDoc({
      amount: 30,
      category: comida._id,
      transactionDate: day('2026-06-01'),
    });
    await createExpenseDoc({
      amount: 99,
      category: ajena._id,
      transactionDate: may,
      userName: OTHER_USER,
    });
    await createIncomeDoc({ amount: 1000, category: nomina._id, transactionDate: may });
    await createIncomeDoc({ amount: 250, category: traspaso._id, transactionDate: may });
    await createIncomeDoc({ amount: 5, category: comida._id, transactionDate: may });

    const res = await getTotals();

    expect(res.body).toEqual({
      income: 1000,
      expenses: 40,
      savings: 0,
      provisions: 0,
      expensesByCategory: [{ categoryId: comida._id.toString(), amount: 40 }],
    });
  });

  it('coincide con las tarjetas del resumen completo', async () => {
    const comida = await createCategoryWith('Comida', CategoryType.EXPENSE);
    const nomina = await createCategoryWith('Nómina', CategoryType.INCOME);
    const may = day('2026-05-10');
    await createExpenseDoc({ amount: 40, category: comida._id, transactionDate: may });
    await createIncomeDoc({ amount: 900, category: nomina._id, transactionDate: may });
    const viaje = await createSavingProject(0);
    await SavingEntryModel.create({
      projectId: viaje._id,
      amount: 100,
      date: may,
      auditable: createAuditable(USER),
    });

    const [totals, overview] = await Promise.all([
      getTotals(),
      request(app).get('/api/overview').query({ month: 5, year: 2026 }).set('Cookie', authCookie()),
    ]);

    const { expensesByCategory, ...monthTotals } = totals.body;
    expect(overview.body.stats).toMatchObject(monthTotals);
    expect(expensesByCategory).toEqual([{ categoryId: comida._id.toString(), amount: 40 }]);
  });

  it('devuelve ceros si el mes no tiene movimientos', async () => {
    const res = await getTotals();

    expect(res.body).toEqual({
      income: 0,
      expenses: 0,
      savings: 0,
      provisions: 0,
      expensesByCategory: [],
    });
  });

  it('responde 400 con un mes no válido', async () => {
    const res = await request(app)
      .get('/api/overview/stats?month=13&year=2026')
      .set('Cookie', authCookie());

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ message: 'El mes debe estar entre 1 y 12' });
  });

  it('pide sesión', async () => {
    const res = await request(app).get('/api/overview/stats?month=5&year=2026');

    expect(res.status).toBe(401);
  });
});
