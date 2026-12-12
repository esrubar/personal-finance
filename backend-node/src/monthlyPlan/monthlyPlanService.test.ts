import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import {
  getLastMonthPlan,
  getMonthPlan,
  getPlanHistory,
  monthPlanNote,
  saveMonthPlan,
} from './monthlyPlanService';
import { createAuditable } from '../auditable/auditableService';
import { CategoryModel } from '../category/categoryModel';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import {
  day,
  OTHER_USER,
  USER,
  createCategory,
  createExpenseDoc,
  createSavingProject,
} from '../../test/helpers';

/**
 * Hace que el primer commit falle con un TransientTransactionError real: aborta la transacción en
 * el servidor justo antes, así que MongoDB rechaza el commit y mongoose reintenta.
 */
const failFirstCommit = () => {
  const { ClientSession } = mongoose.mongo;
  const commit = ClientSession.prototype.commitTransaction;
  return vi
    .spyOn(ClientSession.prototype, 'commitTransaction')
    .mockImplementationOnce(async function (this: mongoose.mongo.ClientSession) {
      await mongoose.connection.db!.admin().command({ abortTransaction: 1 }, { session: this });
      return commit.call(this);
    });
};

describe('getLastMonthPlan', () => {
  const categoryId = new Types.ObjectId().toString();
  const projectId = new Types.ObjectId();

  /** Presupuesto y aportación de un mes, los dos con el mismo importe para reconocerlo. */
  const createPlan = async (year: number, month: number, amount: number) => {
    const auditable = createAuditable(USER);
    await CategoryBudgetModel.create({ categoryId, year, month, budgetAmount: amount, auditable });
    const date = new Date(Date.UTC(year, month - 1, 3));
    await SavingEntryModel.create({ projectId, amount, date, auditable });
  };

  beforeEach(async () => {
    // "Hoy" en junio de 2026: así se nota si se usa el mes actual en vez del pedido
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 15));

    await createPlan(2024, 12, 2412);
    await createPlan(2025, 12, 2512);
    await createPlan(2026, 1, 2601);
    await createPlan(2026, 2, 2602);
    await createPlan(2026, 6, 2606);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { name: 'enero copia diciembre del año anterior', month: 1, amount: 2512 },
    { name: 'febrero copia enero', month: 2, amount: 2601 },
    { name: 'marzo copia febrero', month: 3, amount: 2602 },
  ])('$name', async ({ month, amount }) => {
    const plan = await getLastMonthPlan({ userName: USER, year: 2026, month });

    expect(plan).toEqual([
      { _id: expect.any(String), categoryId, amount },
      { projectId: projectId.toString(), amount },
    ]);
  });
});

describe('saveMonthPlan', () => {
  const period = { userName: USER, month: 12, year: 2026 };

  const projectAmount = async (id: Types.ObjectId) =>
    (await SavingProjectModel.findById(id).lean())?.amount;

  const planEntries = () => SavingEntryModel.find({ note: monthPlanNote(12, 2026) }).lean();

  /** Categoría y proyecto del usuario, con el proyecto en 1000 €. */
  const setup = async () => {
    const category = await createCategory();
    const project = await createSavingProject(1000);
    return { categoryId: category._id.toString(), project };
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('crea los presupuestos y las aportaciones y suma al proyecto', async () => {
    const { categoryId, project } = await setup();

    const plan = await saveMonthPlan(period, {
      budgets: [{ categoryId, amount: 300 }],
      savings: [{ projectId: project._id.toString(), amount: 100 }],
    });

    expect(plan).toEqual([
      { _id: expect.any(String), categoryId, amount: 300 },
      { _id: expect.any(String), projectId: project._id.toString(), amount: 100 },
    ]);
    const [entry] = await planEntries();
    expect(entry).toMatchObject({ amount: 100, date: day('2026-12-03') });
    expect(await projectAmount(project._id)).toBe(1100);
  });

  it('al reemplazar el plan ajusta el proyecto solo con la diferencia', async () => {
    const { categoryId, project } = await setup();
    const projectId = project._id.toString();
    await saveMonthPlan(period, {
      budgets: [{ categoryId, amount: 300 }],
      savings: [{ projectId, amount: 100 }],
    });

    await saveMonthPlan(period, {
      budgets: [{ categoryId, amount: 250 }],
      savings: [{ projectId, amount: 130 }],
    });

    expect(await projectAmount(project._id)).toBe(1130);
    expect((await planEntries()).map((e) => e.amount)).toEqual([130]);
    const budgets = await CategoryBudgetModel.find().lean();
    expect(budgets.map((b) => b.budgetAmount)).toEqual([250]);
  });

  it('guardar dos veces lo mismo no cambia nada', async () => {
    const { categoryId, project } = await setup();
    const data = {
      budgets: [{ categoryId, amount: 300 }],
      savings: [{ projectId: project._id.toString(), amount: 100 }],
    };
    await saveMonthPlan(period, data);
    const before = {
      budgets: await CategoryBudgetModel.find().lean(),
      entries: await SavingEntryModel.find().lean(),
    };

    await saveMonthPlan(period, data);

    expect(await CategoryBudgetModel.find().lean()).toEqual(before.budgets);
    expect(await SavingEntryModel.find().lean()).toEqual(before.entries);
    expect(await projectAmount(project._id)).toBe(1100);
  });

  it('borra lo que se quita del plan y lo resta del proyecto', async () => {
    const { categoryId, project } = await setup();
    await saveMonthPlan(period, {
      budgets: [{ categoryId, amount: 300 }],
      savings: [{ projectId: project._id.toString(), amount: 100 }],
    });

    expect(await saveMonthPlan(period, { budgets: [], savings: [] })).toEqual([]);

    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
    expect(await SavingEntryModel.countDocuments()).toBe(0);
    expect(await projectAmount(project._id)).toBe(1000);
  });

  it('no toca las aportaciones manuales ni los planes de otros meses o usuarios', async () => {
    const { project } = await setup();
    const projectId = project._id.toString();
    const date = day('2026-12-10');
    await SavingEntryModel.create([
      { projectId, amount: 40, note: 'Manual', date, auditable: createAuditable(USER) },
      {
        projectId,
        amount: 50,
        note: monthPlanNote(11, 2026),
        date,
        auditable: createAuditable(USER),
      },
      {
        projectId,
        amount: 60,
        note: monthPlanNote(12, 2026),
        date,
        auditable: createAuditable(OTHER_USER),
      },
    ]);

    await saveMonthPlan(period, { budgets: [], savings: [{ projectId, amount: 100 }] });

    const amounts = (await SavingEntryModel.find().lean()).map((e) => e.amount).sort();
    expect(amounts).toEqual([100, 40, 50, 60]);
    expect(await projectAmount(project._id)).toBe(1100);
  });

  it('si falla una parte no se guarda nada', async () => {
    const { categoryId, project } = await setup();
    const other = await createSavingProject(500);
    // El primer ajuste de saldo pasa y el segundo falla, a mitad de la transacción
    const updateOne = SavingProjectModel.updateOne.bind(SavingProjectModel);
    vi.spyOn(SavingProjectModel, 'updateOne')
      .mockImplementationOnce(updateOne as never)
      .mockRejectedValueOnce(new Error('fallo de prueba'));

    await expect(
      saveMonthPlan(period, {
        budgets: [{ categoryId, amount: 300 }],
        savings: [
          { projectId: project._id.toString(), amount: 100 },
          { projectId: other._id.toString(), amount: 50 },
        ],
      }),
    ).rejects.toThrow('fallo de prueba');

    vi.restoreAllMocks();
    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
    expect(await SavingEntryModel.countDocuments()).toBe(0);
    expect(await projectAmount(project._id)).toBe(1000);
    expect(await projectAmount(other._id)).toBe(500);
  });

  it('si el commit falla y se reintenta no duplica nada', async () => {
    const { categoryId, project } = await setup();
    const commitSpy = failFirstCommit();

    await saveMonthPlan(period, {
      budgets: [{ categoryId, amount: 300 }],
      savings: [{ projectId: project._id.toString(), amount: 100 }],
    });

    expect(commitSpy).toHaveBeenCalledTimes(2);
    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
    expect(await SavingEntryModel.countDocuments()).toBe(1);
    expect(await projectAmount(project._id)).toBe(1100);
  });

  it('deja una sola aportación por proyecto si había duplicadas de antes', async () => {
    const { categoryId, project } = await setup();
    const projectId = project._id.toString();
    const auditable = createAuditable(USER);
    const date = day('2026-12-03');
    const note = monthPlanNote(12, 2026);
    await SavingEntryModel.create([
      { projectId, amount: 100, note, date, auditable },
      { projectId, amount: 100, note, date, auditable },
    ]);

    expect(await getMonthPlan(period)).toContainEqual(
      expect.objectContaining({ projectId, amount: 200 }),
    );
    await saveMonthPlan(period, {
      budgets: [{ categoryId, amount: 300 }],
      savings: [{ projectId, amount: 130 }],
    });

    expect(await CategoryBudgetModel.countDocuments()).toBe(1);
    expect((await planEntries()).map((e) => e.amount)).toEqual([130]);
    // Las dos aportaciones sumaban 200 y ahora queda 130: se restan 70
    expect(await projectAmount(project._id)).toBe(930);
  });

  it.each([
    {
      name: 'una categoría de otro usuario',
      data: async () => ({
        budgets: [
          { categoryId: (await createCategory('Ajena', OTHER_USER))._id.toString(), amount: 1 },
        ],
        savings: [],
      }),
      message: 'La categoría no existe',
    },
    {
      name: 'un proyecto de otro usuario',
      data: async () => ({
        budgets: [],
        savings: [
          { projectId: (await createSavingProject(0, OTHER_USER))._id.toString(), amount: 1 },
        ],
      }),
      message: 'El proyecto de ahorro no existe',
    },
    // El formato del plan (ids, importes, repetidos) lo valida el esquema: ver
    // test/monthlyPlan.e2e.test.ts
  ])('rechaza $name con 400 y no guarda nada', async ({ data, message }) => {
    await expect(saveMonthPlan(period, await data())).rejects.toMatchObject({
      status: 400,
      message,
    });

    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
    expect(await SavingEntryModel.countDocuments()).toBe(0);
  });
});

describe('getMonthPlan', () => {
  it('devuelve los presupuestos del mes y las aportaciones del plan, no las manuales', async () => {
    const categoryId = new Types.ObjectId().toString();
    const projectId = new Types.ObjectId();
    const auditable = createAuditable(USER);
    const date = day('2026-12-03');
    await CategoryBudgetModel.create([
      { categoryId, month: 12, year: 2026, budgetAmount: 300, auditable },
      { categoryId, month: 11, year: 2026, budgetAmount: 999, auditable },
    ]);
    await SavingEntryModel.create([
      { projectId, amount: 100, note: monthPlanNote(12, 2026), date, auditable },
      { projectId, amount: 40, note: 'Manual', date, auditable },
    ]);

    expect(await getMonthPlan({ userName: USER, month: 12, year: 2026 })).toEqual([
      { _id: expect.any(String), categoryId, amount: 300 },
      { _id: expect.any(String), projectId: projectId.toString(), amount: 100 },
    ]);
  });
});

describe('getPlanHistory', () => {
  const NOW = day('2026-12-12');
  const JANUARY = { userName: USER, month: 1, year: 2027 };

  const createExpenseCategory = async (data: object = {}) =>
    (
      await CategoryModel.create({
        name: 'Compra',
        type: 'expense',
        isCalculable: true,
        auditable: createAuditable(USER),
        ...data,
      })
    )._id;

  const spend = (category: Types.ObjectId, date: string, amount: number, data: object = {}) =>
    createExpenseDoc({ category, transactionDate: day(date), amount, ...data });

  const budget = (categoryId: Types.ObjectId, year: number, month: number, budgetAmount: number) =>
    CategoryBudgetModel.create({
      categoryId: categoryId.toString(),
      year,
      month,
      budgetAmount,
      auditable: createAuditable(USER),
    });

  it.each([
    { name: 'un plan pasado usa los 3 anteriores', month: 2, year: 2026, months: [11, 12, 1] },
    { name: 'el del mes en curso, también', month: 12, year: 2026, months: [9, 10, 11] },
    { name: 'uno futuro no usa el mes en curso', month: 1, year: 2027, months: [9, 10, 11] },
    { name: 'ni meses aún sin empezar', month: 6, year: 2027, months: [9, 10, 11] },
  ])('$name', async ({ month, year, months }) => {
    const history = await getPlanHistory({ userName: USER, month, year }, NOW);

    expect(history.months.map((m) => m.month)).toEqual(months);
    expect(history.categories).toEqual([]);
  });

  it('en el cambio de año cada mes lleva su año', async () => {
    const { months } = await getPlanHistory({ userName: USER, month: 2, year: 2026 }, NOW);

    expect(months).toEqual([
      { month: 11, year: 2025 },
      { month: 12, year: 2025 },
      { month: 1, year: 2026 },
    ]);
  });

  it('devuelve lo previsto y lo gastado de cada mes y la media, con los meses vacíos a 0', async () => {
    const category = await createExpenseCategory();
    await budget(category, 2026, 10, 30);
    await budget(category, 2026, 11, 30);
    await spend(category, '2026-10-31', 60);
    await spend(category, '2026-11-01', 25);
    await spend(category, '2026-11-30', 15.01);
    // Fuera de los 3 meses
    await spend(category, '2026-08-31', 999);
    await spend(category, '2026-12-01', 999);

    expect((await getPlanHistory(JANUARY, NOW)).categories).toEqual([
      {
        categoryId: category.toString(),
        average: 33.34,
        months: [
          { planned: null, spent: 0 },
          { planned: 30, spent: 60 },
          { planned: 30, spent: 40.01 },
        ],
      },
    ]);
  });

  it('suma lo realmente gastado (realAmount), no el importe del cargo', async () => {
    const category = await createExpenseCategory();
    await spend(category, '2026-11-10', 90, { realAmount: 30 });

    const [history] = (await getPlanHistory(JANUARY, NOW)).categories;

    expect(history.average).toBe(10);
  });

  it('incluye una categoría con presupuesto y sin gasto, y otra con gasto y sin presupuesto', async () => {
    const planned = await createExpenseCategory({ name: 'Ocio' });
    const unplanned = await createExpenseCategory({ name: 'Farmacia' });
    await budget(planned, 2026, 11, 100);
    await spend(unplanned, '2026-11-10', 30);

    const { categories } = await getPlanHistory(JANUARY, NOW);

    expect(categories.map(({ categoryId, average }) => [categoryId, average])).toEqual([
      [planned.toString(), 0],
      [unplanned.toString(), 10],
    ]);
  });

  it('no cuenta gastos de proyectos, categorías no calculables ni datos de otro usuario', async () => {
    const category = await createExpenseCategory();
    const notCalculable = await createExpenseCategory({ name: 'Traspasos', isCalculable: false });
    const project = await createSavingProject();
    await spend(category, '2026-11-10', 500, { projectId: project._id });
    await spend(category, '2026-11-10', 500, { userName: OTHER_USER });
    await spend(notCalculable, '2026-11-10', 500);
    await budget(notCalculable, 2026, 11, 500);

    expect((await getPlanHistory(JANUARY, NOW)).categories).toEqual([]);
  });

  describe('fondos para gastos', () => {
    const createProvision = async (userName = USER) => {
      const project = await createSavingProject(320, userName);
      await SavingProjectModel.updateOne({ _id: project._id }, { kind: 'provision' });
      return project._id;
    };

    const contribute = (projectId: Types.ObjectId, date: string) =>
      SavingEntryModel.create({
        projectId,
        amount: 150,
        date: day(date),
        auditable: createAuditable(USER),
      });

    const projectsOf = async () => (await getPlanHistory(JANUARY, NOW)).projects;

    it('media de los 12 últimos meses terminados, sin contar lo de fuera', async () => {
      const category = await createExpenseCategory();
      const projectId = await createProvision();
      const pay = (date: string, amount: number) => spend(category, date, amount, { projectId });
      await pay('2025-11-30', 999);
      await pay('2025-12-01', 1000);
      await pay('2026-11-30', 1160);
      await pay('2026-12-01', 999);

      expect(await projectsOf()).toEqual([
        { projectId: projectId.toString(), average: 180, monthCount: 12 },
      ]);
    });

    it.each([
      { name: 'primer gasto', entry: undefined, monthCount: 2, average: 150 },
      {
        name: 'primera aportación, si es anterior',
        entry: '2026-08-03',
        monthCount: 4,
        average: 75,
      },
      { name: 'aportación posterior al gasto', entry: '2026-11-03', monthCount: 2, average: 150 },
      {
        name: 'aportación de hace más de un año',
        entry: '2025-01-03',
        monthCount: 12,
        average: 25,
      },
    ])('en un fondo reciente cuenta desde: $name', async ({ entry, monthCount, average }) => {
      const category = await createExpenseCategory();
      const projectId = await createProvision();
      await spend(category, '2026-10-15', 300, { projectId });
      if (entry) await contribute(projectId, entry);

      expect(await projectsOf()).toEqual([
        { projectId: projectId.toString(), average, monthCount },
      ]);
    });

    it('cuenta realAmount y también las categorías no calculables', async () => {
      const category = await createExpenseCategory({ isCalculable: false });
      const projectId = await createProvision();
      await spend(category, '2026-11-15', 90, { projectId, realAmount: 30 });

      expect(await projectsOf()).toEqual([
        { projectId: projectId.toString(), average: 30, monthCount: 1 },
      ]);
    });

    it('no incluye proyectos de ahorro, fondos sin gastos ni los de otro usuario', async () => {
      const category = await createExpenseCategory();
      const saving = (await createSavingProject())._id;
      await spend(category, '2026-11-15', 100, { projectId: saving });
      await contribute(await createProvision(), '2026-10-03');
      const other = await createProvision(OTHER_USER);
      await spend(category, '2026-11-15', 100, { projectId: other, userName: OTHER_USER });

      expect(await projectsOf()).toEqual([]);
    });
  });
});
