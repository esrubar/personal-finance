import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { getLastMonthPlan } from './monthlyPlanService';
import { createAuditable } from '../auditable/auditableService';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { USER } from '../../test/helpers';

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
