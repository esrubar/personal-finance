import mongoose, { ClientSession, Types } from 'mongoose';
import { createAuditable, getAuditableUpdateFields } from '../auditable/auditableService';
import { assertOwnCategories } from '../category/categoryOwnership';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { BadRequestError } from '../errors/errors';
import { OverviewParams } from '../overview/overview';
import { fetchMonthlyBudgets, fetchMonthlyExpenses } from '../overview/overviewService';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { adjustProjectBalance, roundToCents } from '../savingProject/projectBalance';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import { currentMonth, getMonthRange, previousMonth } from '../utils/dateUtils';
import { CategoryHistoryDto, MonthPlanLineDto, PlanHistoryDto } from './monthlyPlanDTO';
import { SaveMonthPlanInput } from './monthlyPlanSchema';

const PROJECT_NOT_FOUND = 'El proyecto de ahorro no existe';

/** Nota que identifica las aportaciones creadas por el plan de un mes. */
export const monthPlanNote = (month: number, year: number) => `Monthly Plan ${month}/${year}`;

interface PlanLine {
  id: string;
  amount: number;
}

/** Comprueba que todos los proyectos existen y son del usuario; si no, `BadRequestError`. */
const assertOwnProjects = async (ids: string[], userName: string, session: ClientSession) => {
  if (ids.length === 0) return;
  const owned = await SavingProjectModel.countDocuments({
    _id: { $in: ids },
    'auditable.createdBy': userName,
  }).session(session);
  if (owned !== ids.length) throw new BadRequestError(PROJECT_NOT_FOUND);
};

/** Agrupa documentos por una clave (como texto) conservando el orden. */
const groupBy = <T>(items: T[], key: (item: T) => string) => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return groups;
};

/**
 * Deja los presupuestos del mes igual que `budgets`: crea o actualiza por
 * `(usuario, categoryId, year, month)` solo los que cambian y borra los que no están.
 */
const replaceBudgets = async (
  budgets: PlanLine[],
  month: number,
  year: number,
  userName: string,
  session: ClientSession,
) => {
  const monthFilter = { 'auditable.createdBy': userName, month, year };
  const existing = await CategoryBudgetModel.find(monthFilter).session(session);
  const byCategory = new Map(existing.map((b) => [b.categoryId.toString(), b]));

  for (const { id: categoryId, amount } of budgets) {
    // El índice único de CategoryBudget garantiza como mucho uno por categoría y mes
    const current = byCategory.get(categoryId);
    if (current && current.budgetAmount === amount) continue;

    const { createdAt } = createAuditable(userName);
    await CategoryBudgetModel.updateOne(
      { ...monthFilter, categoryId },
      {
        $set: { budgetAmount: amount, ...getAuditableUpdateFields(userName) },
        $setOnInsert: { 'auditable.createdAt': createdAt },
      },
      { upsert: true, session },
    );
  }

  await CategoryBudgetModel.deleteMany({
    ...monthFilter,
    categoryId: { $nin: budgets.map((b) => b.id) },
  }).session(session);
};

/**
 * Deja las aportaciones del plan del mes igual que `savings` (una por proyecto) y corrige el saldo
 * de cada proyecto con la diferencia. Las aportaciones sin la nota del plan no se tocan.
 */
const replaceSavings = async (
  savings: PlanLine[],
  month: number,
  year: number,
  userName: string,
  session: ClientSession,
) => {
  const note = monthPlanNote(month, year);
  const existing = await SavingEntryModel.find({ 'auditable.createdBy': userName, note }).session(
    session,
  );
  const byProject = groupBy(existing, (e) => e.projectId.toString());
  const total = (entries: typeof existing) =>
    roundToCents(entries.reduce((s, e) => s + e.amount, 0));

  for (const { id: projectId, amount } of savings) {
    const entries = byProject.get(projectId) ?? [];
    const [kept, ...duplicates] = entries;

    if (duplicates.length > 0) {
      await SavingEntryModel.deleteMany({ _id: { $in: duplicates.map((d) => d._id) } }).session(
        session,
      );
    }
    if (!kept) {
      await SavingEntryModel.create(
        [
          {
            projectId: new Types.ObjectId(projectId),
            amount,
            note,
            // Día de calendario (00:00 UTC), como el resto de fechas de movimientos
            date: new Date(Date.UTC(year, month - 1, 3)),
            auditable: createAuditable(userName),
          },
        ],
        { session },
      );
    } else if (kept.amount !== amount) {
      await SavingEntryModel.updateOne(
        { _id: kept._id },
        { $set: { amount, ...getAuditableUpdateFields(userName) } },
        { session },
      );
    }

    const delta = roundToCents(amount - total(entries));
    if (delta !== 0) await adjustProjectBalance(projectId, delta, userName, session);
  }

  const kept = new Set(savings.map((s) => s.id));
  for (const [projectId, entries] of byProject) {
    if (kept.has(projectId)) continue;
    await SavingEntryModel.deleteMany({ _id: { $in: entries.map((e) => e._id) } }).session(session);
    // Si el proyecto ya se borró no hay saldo que ajustar
    await adjustProjectBalance(projectId, -total(entries), userName, session);
  }
};

/**
 * Plan guardado de un mes: sus presupuestos y las aportaciones del plan (nota
 * `Monthly Plan M/AAAA`), sumadas por proyecto.
 */
export const getMonthPlan = async ({
  month,
  year,
  userName,
}: OverviewParams): Promise<MonthPlanLineDto[]> => {
  const [budgets, entries] = await Promise.all([
    CategoryBudgetModel.find({ 'auditable.createdBy': userName, month, year })
      .select('_id categoryId budgetAmount')
      .lean(),
    SavingEntryModel.find({ 'auditable.createdBy': userName, note: monthPlanNote(month, year) })
      .select('_id projectId amount')
      .lean(),
  ]);

  const savings = [...groupBy(entries, (e) => e.projectId.toString())].map(
    ([projectId, group]) => ({
      _id: group[0]._id.toString(),
      projectId,
      amount: roundToCents(group.reduce((s, e) => s + e.amount, 0)),
    }),
  );

  return [
    ...budgets.map((b) => ({
      _id: b._id.toString(),
      categoryId: b.categoryId.toString(),
      amount: b.budgetAmount,
    })),
    ...savings,
  ];
};

/**
 * Guarda el plan de un mes en una transacción. Si el mes ya tiene plan lo reemplaza: el plan queda
 * igual que `data`, y guardar dos veces lo mismo no cambia nada. Si algo falla no se guarda nada.
 * El mes, el año y el formato del plan ya vienen validados por la ruta.
 */
export const saveMonthPlan = async (
  { month, year, userName }: OverviewParams,
  data: SaveMonthPlanInput,
) => {
  const budgets = data.budgets.map(({ categoryId, amount }) => ({ id: categoryId, amount }));
  const savings = data.savings.map(({ projectId, amount }) => ({ id: projectId, amount }));

  await mongoose.connection.transaction(async (session) => {
    await assertOwnCategories(
      budgets.map((b) => b.id),
      userName,
      session,
    );
    await assertOwnProjects(
      savings.map((s) => s.id),
      userName,
      session,
    );

    await replaceBudgets(budgets, month, year, userName, session);
    await replaceSavings(savings, month, year, userName, session);
  });

  return getMonthPlan({ month, year, userName });
};

export const getLastMonthPlan = async (overviewParams: OverviewParams) => {
  // El mes anterior a enero es diciembre del año anterior
  const isJanuary = overviewParams.month === 1;
  const year = isJanuary ? overviewParams.year - 1 : overviewParams.year;
  const month = isJanuary ? 12 : overviewParams.month - 1;

  const { firstDay, lastDay } = getMonthRange(year, month);

  const budgets = await CategoryBudgetModel.find({
    'auditable.createdBy': overviewParams.userName,
    month,
    year,
  })
    .select('_id categoryId budgetAmount')
    .lean();

  const savingStats = await SavingEntryModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        date: { $gte: firstDay, $lte: lastDay },
      },
    },
    {
      $group: {
        _id: '$projectId',
        amount: { $sum: '$amount' },
      },
    },
  ]);

  const formattedBudgets: MonthPlanLineDto[] = budgets.map((b) => ({
    _id: b._id.toString(),
    categoryId: b.categoryId.toString(),
    amount: b.budgetAmount,
  }));

  const formattedSavings: MonthPlanLineDto[] = savingStats.map((s) => ({
    projectId: s._id.toString(),
    amount: s.amount,
  }));

  const result: MonthPlanLineDto[] = [...formattedBudgets, ...formattedSavings];
  return result;
};

// Meses que se tienen en cuenta para ajustar la previsión
const PLAN_HISTORY_MONTHS = 3;

/**
 * Últimos meses terminados antes del mes del plan, del más antiguo al más reciente. El mes en curso
 * no cuenta: está a medias y bajaría la media.
 */
const finishedMonthsBefore = (month: number, year: number, now: Date) => {
  const current = currentMonth(now);
  const isFuture = year * 12 + month > current.year * 12 + current.month;
  let period = isFuture ? current : { month, year };

  const months: { month: number; year: number }[] = [];
  for (let i = 0; i < PLAN_HISTORY_MONTHS; i++) {
    period = previousMonth(period.month, period.year);
    months.unshift(period);
  }
  return months;
};

/**
 * Lo previsto y lo gastado por categoría en los 3 últimos meses terminados antes del mes del plan,
 * con los mismos criterios que el resumen. En la media, un mes sin gasto cuenta como 0 €. Solo
 * incluye las categorías con presupuesto o gasto en alguno de esos meses.
 */
export const getPlanHistory = async (
  { month, year, userName }: OverviewParams,
  now: Date = new Date(),
): Promise<PlanHistoryDto> => {
  const months = finishedMonthsBefore(month, year, now);

  const monthData = await Promise.all(
    months.map(async (period) => {
      const { firstDay, lastDay } = getMonthRange(period.year, period.month);
      const [budgets, expenses] = await Promise.all([
        fetchMonthlyBudgets(userName, period.month, period.year),
        fetchMonthlyExpenses(userName, firstDay, lastDay),
      ]);
      return {
        planned: new Map(budgets.map((b) => [b.categoryId, b.amount])),
        spent: new Map(expenses.map((e) => [e.categoryId, e.amount])),
      };
    }),
  );

  const categoryIds = new Set(
    monthData.flatMap(({ planned, spent }) => [...planned.keys(), ...spent.keys()]),
  );
  const categories = [...categoryIds].map((categoryId): CategoryHistoryDto => {
    const categoryMonths = monthData.map(({ planned, spent }) => ({
      planned: planned.get(categoryId) ?? null,
      spent: roundToCents(spent.get(categoryId) ?? 0),
    }));
    const total = categoryMonths.reduce((sum, m) => sum + m.spent, 0);
    return {
      categoryId,
      average: roundToCents(total / PLAN_HISTORY_MONTHS),
      months: categoryMonths,
    };
  });

  return { months, categories };
};
