import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { getLastMonthPlan, getMonthPlan, monthPlanNote, saveMonthPlan } from './monthlyPlanService';
import { createAuditable } from '../auditable/auditableService';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import { OTHER_USER, USER, createCategory, createSavingProject } from '../../test/helpers';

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
    const date = new Date(year, month - 1, 3);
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
    expect(entry).toMatchObject({ amount: 100, date: new Date(2026, 11, 3) });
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
    const date = new Date(2026, 11, 10);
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
    const date = new Date(2026, 11, 3);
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
      }),
      message: 'La categoría no existe',
    },
    {
      name: 'un proyecto de otro usuario',
      data: async () => ({
        savings: [
          { projectId: (await createSavingProject(0, OTHER_USER))._id.toString(), amount: 1 },
        ],
      }),
      message: 'El proyecto de ahorro no existe',
    },
    {
      name: 'un proyecto con id mal formado',
      data: async () => ({ savings: [{ projectId: 'abc', amount: 1 }] }),
      message: 'El proyecto de ahorro no existe',
    },
    {
      name: 'un importe negativo',
      data: async () => ({ savings: [{ projectId: new Types.ObjectId().toString(), amount: -5 }] }),
      message: 'Los importes del plan tienen que ser números mayores o iguales que 0',
    },
    {
      name: 'una categoría repetida',
      data: async () => {
        const categoryId = (await createCategory())._id.toString();
        return {
          budgets: [
            { categoryId, amount: 1 },
            { categoryId, amount: 2 },
          ],
        };
      },
      message: 'Hay categorías repetidas en el plan',
    },
    {
      name: 'un proyecto repetido',
      data: async () => {
        const projectId = (await createSavingProject())._id.toString();
        return {
          savings: [
            { projectId, amount: 1 },
            { projectId, amount: 2 },
          ],
        };
      },
      message: 'Hay proyectos repetidos en el plan',
    },
    {
      name: 'una lista que no es una lista',
      data: async () => ({ budgets: 'nada' }),
      message: 'El plan no es válido',
    },
  ])('rechaza $name con 400 y no guarda nada', async ({ data, message }) => {
    await expect(saveMonthPlan(period, await data())).rejects.toMatchObject({
      status: 400,
      message,
    });

    expect(await CategoryBudgetModel.countDocuments()).toBe(0);
    expect(await SavingEntryModel.countDocuments()).toBe(0);
  });

  it('rechaza un mes no válido', async () => {
    await expect(saveMonthPlan({ ...period, month: 13 }, {})).rejects.toMatchObject({
      status: 400,
    });
    await expect(getMonthPlan({ ...period, month: Number.NaN })).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe('getMonthPlan', () => {
  it('devuelve los presupuestos del mes y las aportaciones del plan, no las manuales', async () => {
    const categoryId = new Types.ObjectId().toString();
    const projectId = new Types.ObjectId();
    const auditable = createAuditable(USER);
    const date = new Date(2026, 11, 3);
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
