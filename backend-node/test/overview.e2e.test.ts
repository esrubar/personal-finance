import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
  OTHER_USER,
  USER,
  authCookie,
  createCategory,
  createExpenseDoc,
  createIncomeDoc,
  createSavingProject,
} from './helpers';

describe('GET /api/overview?month=&year=', () => {
  it('devuelve las cifras del mes indicado', async () => {
    const category = await createCategory();
    // Solo cuentan los gastos de categorías de tipo gasto
    await CategoryModel.updateOne({ _id: category._id }, { type: CategoryType.EXPENSE });
    await createExpenseDoc({
      amount: 40,
      category: category._id,
      transactionDate: new Date(2026, 4, 15),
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
        transactionDate: new Date(2026, 4, 10),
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

  describe('gráfico de evolución y tarjetas usan el mismo mes', () => {
    // Zona horaria con desfase respecto a UTC, como la del servidor en local: así el test falla
    // aunque se ejecute en una máquina en UTC
    const originalTz = process.env.TZ;
    beforeEach(() => {
      process.env.TZ = 'Europe/Madrid';
    });
    afterEach(() => {
      // Asignar `undefined` dejaría TZ con el texto "undefined" y Node sin zona horaria
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    });

    it('cuenta en el mismo mes un movimiento de las primeras horas del día 1', async () => {
      const comida = await createCategory('Comida');
      await CategoryModel.updateOne({ _id: comida._id }, { type: CategoryType.EXPENSE });
      const nomina = await createCategory('Nómina');
      await CategoryModel.updateOne({ _id: nomina._id }, { type: CategoryType.INCOME });
      // 1 de mayo a las 00:30 en Madrid: 30 de abril en UTC
      const firstOfMay = new Date(2026, 4, 1, 0, 30);
      await createExpenseDoc({ amount: 40, category: comida._id, transactionDate: firstOfMay });
      await createIncomeDoc({ amount: 1000, category: nomina._id, transactionDate: firstOfMay });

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
      await contribute(viaje._id, 300, new Date(2026, 4, 1));
      await contribute(antiguo._id, 50, new Date(2026, 4, 2));
      await contribute(fijos._id, 200, new Date(2026, 4, 1));
      // Fuera del mes o de otro usuario: no cuentan
      await contribute(viaje._id, 1000, new Date(2026, 5, 1));
      const ajeno = await createProject('Ajeno', 'provision', OTHER_USER);
      await contribute(ajeno._id, 999, new Date(2026, 4, 1), OTHER_USER);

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
      const may = new Date(2026, 4, 10);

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
      await contribute(viaje._id, 300, new Date(2026, 3, 10));
      await contribute(antiguo._id, 50, new Date(2026, 4, 2));
      await contribute(fijos._id, 200, new Date(2026, 4, 1, 0, 30));
      // De otro año o de otro usuario: no cuentan
      await contribute(viaje._id, 1000, new Date(2025, 4, 1));
      const ajeno = await createProject('Ajeno', 'saving', OTHER_USER);
      await contribute(ajeno._id, 999, new Date(2026, 4, 1), OTHER_USER);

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
        transactionDate: new Date(2026, 3, 10),
      });
      await createIncomeDoc({
        amount: 2000,
        category: nomina._id,
        transactionDate: new Date(2026, 3, 1),
      });
      await SavingEntryModel.create({
        projectId: viaje._id,
        amount: 300,
        date: new Date(2026, 3, 3),
        auditable: createAuditable(USER),
      });
      await SavingEntryModel.create({
        projectId: fijos._id,
        amount: 100,
        date: new Date(2026, 3, 3),
        auditable: createAuditable(USER),
      });
      // Mayo: mes seleccionado, no cuenta en el anterior
      await createExpenseDoc({
        amount: 70,
        category: comida._id,
        transactionDate: new Date(2026, 4, 10),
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
        transactionDate: new Date(2025, 11, 20),
      });

      const res = await getOverview(1, 2026);

      expect(res.body.previousStats).toMatchObject({ expenses: 25 });
    });

    it('devuelve ceros si el mes anterior no tiene movimientos', async () => {
      const res = await getOverview(5, 2026);

      expect(res.body.previousStats).toEqual({ income: 0, expenses: 0, savings: 0, provisions: 0 });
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
