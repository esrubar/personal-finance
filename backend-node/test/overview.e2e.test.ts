import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { createAuditable } from '../src/auditable/auditableService';
import { CategoryModel } from '../src/category/categoryModel';
import { CategoryType } from '../src/category/categoryDTO';
import { CategoryBudgetModel } from '../src/categoryBudget/categoryBudgetModel';
import { USER, authCookie, createCategory, createExpenseDoc, createIncomeDoc } from './helpers';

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
      process.env.TZ = originalTz;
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
