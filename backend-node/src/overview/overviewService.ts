import { PipelineStage } from 'mongoose';
import { CategoryType } from '../category/categoryDTO';
import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { ExpenseModel } from '../expense/expenseModel';
import { IncomeModel } from '../income/incomeModel';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { roundToCents } from '../savingProject/projectBalance';
import { SavingProjectModel } from '../savingProject/savingProjectModel';
import {
  currentMonth,
  getFullYear,
  getMonthRange,
  monthNames,
  previousMonth,
} from '../utils/dateUtils';
import { excludeProjectExpenses } from '../utils/queryHelper';
import {
  AggregatedData,
  Evolution,
  EvolutionType,
  MensualExpenseCompare,
  MonthlyComparisonResponse,
  MonthlyContributions,
  MonthStats,
  MonthTotals,
  OverviewParams,
  SavingsBalancePoint,
  SpentFromSavingsLine,
} from './overview';

/**
 * Tras agrupar por categoría (`_id` = id de la categoría), descarta los grupos cuya categoría no es
 * calculable, no es del tipo indicado o ya no existe. Así el `$lookup` se hace una vez por
 * categoría y no una por movimiento.
 */
const calculableCategoryStages = (type: CategoryType): PipelineStage[] => [
  {
    $lookup: {
      from: 'categories',
      localField: '_id',
      foreignField: '_id',
      pipeline: [{ $match: { isCalculable: true, type } }, { $project: { _id: 1 } }],
      as: 'cat',
    },
  },
  { $match: { cat: { $ne: [] } } },
];

export const getTotalMonthlyIncome = async (overviewParams: OverviewParams): Promise<number> => {
  const { firstDay, lastDay } = getMonthRange(overviewParams.year, overviewParams.month);

  const result = await IncomeModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        transactionDate: { $gte: firstDay, $lte: lastDay },
      },
    },
    // Se suma primero por categoría y luego se busca cada categoría una sola vez
    { $group: { _id: '$category', totalAmount: { $sum: '$amount' } } },
    ...calculableCategoryStages(CategoryType.INCOME),
    { $group: { _id: null, totalAmount: { $sum: '$totalAmount' } } },
  ]);

  return result.length > 0 ? result[0].totalAmount : 0;
};

export const getTotalMonthlyExpense = async (overviewParams: OverviewParams): Promise<number> => {
  const { firstDay, lastDay } = getMonthRange(overviewParams.year, overviewParams.month);

  const result = await ExpenseModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        transactionDate: { $gte: firstDay, $lte: lastDay },
        ...excludeProjectExpenses(),
      },
    },
    { $group: { _id: '$category', totalAmount: { $sum: '$realAmount' } } },
    ...calculableCategoryStages(CategoryType.EXPENSE),
    { $group: { _id: null, totalAmount: { $sum: '$totalAmount' } } },
  ]);

  return result.length > 0 ? result[0].totalAmount : 0;
};

/**
 * Enlaza cada documento con su proyecto de ahorro (`projectId`) y añade `isProvision`: si el
 * proyecto es un fondo para gastos. Un proyecto sin tipo guardado (anterior al campo) o que ya no
 * existe cuenta como ahorro.
 */
const projectKindStages = (): PipelineStage[] => [
  {
    $lookup: {
      from: SavingProjectModel.collection.name,
      localField: 'projectId',
      foreignField: '_id',
      pipeline: [{ $project: { name: 1, kind: 1 } }],
      as: 'project',
    },
  },
  { $set: { project: { $first: '$project' } } },
  { $set: { isProvision: { $eq: ['$project.kind', 'provision'] } } },
];

/**
 * Aportaciones del mes separadas en ahorro (proyectos `saving`) y gasto apartado (fondos
 * `provision`).
 */
export const getMonthlyContributions = async (
  overviewParams: OverviewParams,
): Promise<MonthlyContributions> => {
  const { firstDay, lastDay } = getMonthRange(overviewParams.year, overviewParams.month);

  const result: { _id: boolean; totalAmount: number }[] = await SavingEntryModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        date: { $gte: firstDay, $lte: lastDay },
      },
    },
    ...projectKindStages(),
    {
      $group: {
        _id: '$isProvision',
        totalAmount: { $sum: '$amount' },
      },
    },
  ]);

  const total = (isProvision: boolean) =>
    result.find((r) => r._id === isProvision)?.totalAmount ?? 0;

  return { savings: total(false), provisions: total(true) };
};

/**
 * Gastos del mes pagados desde proyectos de ahorro (`saving`), por proyecto y categoría. Los
 * pagados desde fondos para gastos no se incluyen: ya se contaron al apartar el dinero. Solo
 * cuentan las categorías calculables de tipo gasto, igual que en el resto de gastos.
 */
export const getSpentFromSavings = async (
  overviewParams: OverviewParams,
): Promise<SpentFromSavingsLine[]> => {
  const { firstDay, lastDay } = getMonthRange(overviewParams.year, overviewParams.month);

  const result: SpentFromSavingsLine[] = await ExpenseModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        transactionDate: { $gte: firstDay, $lte: lastDay },
        projectId: { $ne: null },
      },
    },
    ...projectKindStages(),
    { $match: { isProvision: false } },
    {
      $lookup: {
        from: 'categories',
        localField: 'category',
        foreignField: '_id',
        as: 'categoryDetails',
      },
    },
    { $unwind: '$categoryDetails' },
    {
      $match: {
        'categoryDetails.isCalculable': true,
        'categoryDetails.type': CategoryType.EXPENSE,
      },
    },
    {
      $group: {
        _id: { project: '$projectId', category: '$category' },
        projectName: { $first: { $ifNull: ['$project.name', 'Sin nombre'] } },
        categoryName: { $first: '$categoryDetails.name' },
        amount: { $sum: '$realAmount' },
      },
    },
    { $project: { _id: 0, projectName: 1, categoryName: 1, amount: 1 } },
    { $sort: { amount: -1, projectName: 1, categoryName: 1 } },
  ]);

  return result;
};

/**
 * Enlaza cada presupuesto con su categoría (en `cat`) y descarta los que no son de una categoría
 * calculable de tipo gasto, el mismo filtro que se aplica a los gastos. También se descartan los
 * presupuestos cuya categoría ya no existe, igual que sus gastos.
 * @param categoryIdField campo con el id de la categoría, guardado como String (p. ej. '$categoryId')
 */
const calculableExpenseCategoryStages = (categoryIdField: string): PipelineStage[] => [
  // categoryId se guarda como String y el _id de la categoría es un ObjectId: se convierte
  // antes de comparar. Si no es un ObjectId válido, el lookup no encuentra nada en vez de fallar.
  {
    $lookup: {
      from: 'categories',
      let: {
        categoryObjectId: {
          $convert: { input: categoryIdField, to: 'objectId', onError: null, onNull: null },
        },
      },
      pipeline: [
        {
          $match: {
            $expr: { $eq: ['$_id', '$$categoryObjectId'] },
            isCalculable: true,
            type: CategoryType.EXPENSE,
          },
        },
        { $project: { name: 1 } },
      ],
      as: 'cat',
    },
  },
  { $unwind: '$cat' },
];

export const getTotalMonthlyBudget = async (overviewParams: OverviewParams): Promise<number> => {
  const result = await CategoryBudgetModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        month: overviewParams.month,
        year: overviewParams.year,
      },
    },
    ...calculableExpenseCategoryStages('$categoryId'),
    {
      $group: {
        _id: null,
        totalAmount: { $sum: '$budgetAmount' },
      },
    },
  ]);

  return result.length > 0 ? result[0].totalAmount : 0;
};

/**
 * Mes (1-12) de la fecha indicada (`transactionDate` por defecto). Las fechas son días de
 * calendario guardados a las 00:00 UTC, así que el mes se toma en UTC, igual que en
 * `getMonthRange`, y no depende de la zona horaria del servidor.
 */
const monthOfTransaction = (dateField = '$transactionDate') => ({
  $month: { date: dateField, timezone: 'UTC' },
});

export const getAnualIncomesAndExpenses = async (
  overviewParams: OverviewParams,
): Promise<Evolution[]> => {
  const { firstDay, lastDay } = getFullYear(overviewParams.year);

  const incomes = await IncomeModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        transactionDate: { $gte: firstDay, $lte: lastDay },
      },
    },
    {
      $lookup: {
        from: 'categories',
        localField: 'category',
        foreignField: '_id',
        as: 'categoryDetails',
      },
    },
    { $unwind: '$categoryDetails' },
    {
      $match: {
        'categoryDetails.isCalculable': true,
        'categoryDetails.type': CategoryType.INCOME,
      },
    },
    {
      $group: {
        _id: monthOfTransaction(),
        totalAmount: { $sum: '$amount' },
      },
    },
    {
      $sort: { _id: 1 },
    },
  ]);

  const expenses = await ExpenseModel.aggregate([
    {
      $match: {
        'auditable.createdBy': overviewParams.userName,
        transactionDate: { $gte: firstDay, $lte: lastDay },
        ...excludeProjectExpenses(),
      },
    },
    {
      $lookup: {
        from: 'categories',
        localField: 'category',
        foreignField: '_id',
        as: 'categoryDetails',
      },
    },
    { $unwind: '$categoryDetails' },
    {
      $match: {
        'categoryDetails.isCalculable': true,
        'categoryDetails.type': CategoryType.EXPENSE,
      },
    },
    {
      $group: {
        _id: monthOfTransaction(),
        totalAmount: { $sum: '$realAmount' },
      },
    },
    {
      $sort: { _id: 1 },
    },
  ]);

  // Aportaciones de cada mes a proyectos de ahorro y a fondos para gastos
  const contributions: { _id: { month: number; isProvision: boolean }; totalAmount: number }[] =
    await SavingEntryModel.aggregate([
      {
        $match: {
          'auditable.createdBy': overviewParams.userName,
          date: { $gte: firstDay, $lte: lastDay },
        },
      },
      ...projectKindStages(),
      {
        $group: {
          _id: { month: monthOfTransaction('$date'), isProvision: '$isProvision' },
          totalAmount: { $sum: '$amount' },
        },
      },
    ]);

  const byMonth = (
    type: EvolutionType,
    totalOf: (monthNumber: number) => number | string | undefined,
  ): Evolution[] =>
    Array.from({ length: 12 }, (_, index) => {
      const monthNumber = index + 1;
      const total = totalOf(monthNumber);
      return {
        month: monthNames[monthNumber],
        type,
        value: total ? parseFloat(String(total)) : 0,
      };
    });

  const contributionOf = (isProvision: boolean) => (monthNumber: number) =>
    contributions.find((c) => c._id.month === monthNumber && c._id.isProvision === isProvision)
      ?.totalAmount;

  return [
    ...byMonth('income', (m) => incomes.find((item) => item._id === m)?.totalAmount),
    ...byMonth('expense', (m) => expenses.find((item) => item._id === m)?.totalAmount),
    ...byMonth('provision', contributionOf(true)),
    ...byMonth('saving', contributionOf(false)),
  ];
};
export const getMonthlyExpenseComparison = async (
  overviewParams: OverviewParams,
): Promise<MonthlyComparisonResponse> => {
  const { firstDay, lastDay } = getMonthRange(overviewParams.year, overviewParams.month);
  const { userName, month, year } = overviewParams;

  const [expenses, budgets] = await Promise.all([
    fetchMonthlyExpenses(userName, firstDay, lastDay),
    fetchMonthlyBudgets(userName, month, year),
  ]);

  const comparison = mergeCategoryData(budgets, expenses);

  const spentByNames = expenses.map((exp) => ({
    categoryName: exp.categoryName || 'Unknown',
    spentAmount: exp.amount,
  }));

  return {
    comparison,
    spentByNames,
  };
};

/** Lo gastado en cada categoría calculable en un periodo, sin lo pagado desde proyectos. */
export async function fetchMonthlyExpenses(
  userName: string,
  start: Date,
  end: Date,
): Promise<AggregatedData[]> {
  return await ExpenseModel.aggregate([
    {
      $match: {
        'auditable.createdBy': userName,
        transactionDate: { $gte: start, $lte: end },
        ...excludeProjectExpenses(),
      },
    },
    // Agrupamos directamente sumando el realAmount de los gastos
    {
      $group: {
        _id: '$category',
        amount: { $sum: '$realAmount' },
      },
    },
    {
      $lookup: {
        from: 'categories',
        localField: '_id',
        foreignField: '_id',
        as: 'cat',
      },
    },
    { $unwind: '$cat' },
    {
      $match: {
        'cat.isCalculable': true,
        'cat.type': CategoryType.EXPENSE,
      },
    },
    {
      $project: {
        _id: 0,
        categoryId: { $toString: '$_id' },
        categoryName: '$cat.name',
        amount: 1,
      },
    },
  ]);
}

/** Lo presupuestado en el mes en cada categoría calculable de gasto. */
export async function fetchMonthlyBudgets(
  userName: string,
  month: number,
  year: number,
): Promise<AggregatedData[]> {
  return CategoryBudgetModel.aggregate([
    {
      $match: {
        'auditable.createdBy': userName,
        month: month,
        year: year,
      },
    },
    {
      $group: {
        _id: '$categoryId',
        amount: { $sum: '$budgetAmount' },
      },
    },
    ...calculableExpenseCategoryStages('$_id'),
    {
      $project: {
        _id: 0,
        categoryId: { $toString: '$_id' }, // Importante para el matching en el Map
        categoryName: '$cat.name',
        amount: 1,
      },
    },
  ]);
}

const mergeCategoryData = (
  budgetList: AggregatedData[],
  expenseList: AggregatedData[],
): MensualExpenseCompare[] => {
  const resultMap = new Map<string, MensualExpenseCompare>();

  expenseList.forEach(({ categoryId, categoryName, amount }) => {
    resultMap.set(categoryId, {
      categoryName: categoryName || 'Sin nombre',
      spentAmount: amount,
      budgetAmount: 0,
    });
  });

  budgetList.forEach(({ categoryId, categoryName, amount }) => {
    const existing = resultMap.get(categoryId);

    if (existing) {
      existing.budgetAmount = amount;
    } else {
      resultMap.set(categoryId, {
        categoryName: categoryName || 'Sin nombre',
        spentAmount: 0,
        budgetAmount: amount,
      });
    }
  });

  return Array.from(resultMap.values());
};

/**
 * Ingresos, gastos y aportaciones del mes anterior al indicado (en enero, diciembre del año
 * anterior), con los mismos criterios que las tarjetas del mes.
 */
export const getPreviousMonthTotals = async (
  overviewParams: OverviewParams,
): Promise<MonthTotals> => {
  return getMonthTotals({
    ...overviewParams,
    ...previousMonth(overviewParams.month, overviewParams.year),
  });
};

/**
 * Ingresos, gastos y aportaciones del mes, con los mismos criterios que las tarjetas del resumen.
 */
export const getMonthTotals = async (overviewParams: OverviewParams): Promise<MonthTotals> => {
  const [income, expenses, contributions] = await Promise.all([
    getTotalMonthlyIncome(overviewParams),
    getTotalMonthlyExpense(overviewParams),
    getMonthlyContributions(overviewParams),
  ]);
  return { income, expenses, ...contributions };
};

/**
 * Totales del mes y sus gastos por categoría (suman `expenses`). Solo consulta ese mes: es lo que
 * necesita el plan mensual.
 */
export const getMonthStats = async (overviewParams: OverviewParams): Promise<MonthStats> => {
  const { firstDay, lastDay } = getMonthRange(overviewParams.year, overviewParams.month);
  const [totals, expenses] = await Promise.all([
    getMonthTotals(overviewParams),
    fetchMonthlyExpenses(overviewParams.userName, firstDay, lastDay),
  ]);
  return {
    ...totals,
    expensesByCategory: expenses.map(({ categoryId, amount }) => ({ categoryId, amount })),
  };
};

// Meses que cubre la evolución del saldo ahorrado
const SAVINGS_HISTORY_MONTHS = 12;

/**
 * Saldo total de los proyectos de ahorro (`saving`; los fondos para gastos no cuentan) al final de
 * cada uno de los últimos 12 meses, terminando en el seleccionado o en el actual si el
 * seleccionado es futuro.
 *
 * Se reconstruye hacia atrás desde el saldo actual: al final de un mes, el saldo es el actual
 * menos las aportaciones posteriores más los gastos pagados desde el proyecto posteriores. Así la
 * serie siempre termina en el total real; un saldo editado a mano en un proyecto cuenta como si
 * siempre hubiera estado ahí.
 */
export const getSavingsBalanceHistory = async (
  overviewParams: OverviewParams,
  today: Date = new Date(),
): Promise<SavingsBalancePoint[]> => {
  const { userName } = overviewParams;
  const current = currentMonth(today);
  const isFuture =
    overviewParams.year * 12 + overviewParams.month > current.year * 12 + current.month;
  let { month, year } = isFuture ? current : overviewParams;

  const months: { month: number; year: number }[] = [];
  for (let i = 0; i < SAVINGS_HISTORY_MONTHS; i++) {
    months.unshift({ month, year });
    ({ month, year } = previousMonth(month, year));
  }
  const ends = months.map((m) => getMonthRange(m.year, m.month).lastDay);

  const projects = await SavingProjectModel.find(
    { 'auditable.createdBy': userName, kind: { $ne: 'provision' } },
    { amount: 1 },
  ).lean();
  const projectIds = projects.map((p) => p._id);
  const currentBalance = projects.reduce((sum, p) => sum + (p.amount ?? 0), 0);

  // Solo hacen falta los movimientos posteriores al final del primer mes
  const after = { $gt: ends[0] };
  const [entries, expenses] = await Promise.all([
    SavingEntryModel.find(
      { 'auditable.createdBy': userName, projectId: { $in: projectIds }, date: after },
      { amount: 1, date: 1 },
    ).lean(),
    ExpenseModel.find(
      { 'auditable.createdBy': userName, projectId: { $in: projectIds }, transactionDate: after },
      { realAmount: 1, transactionDate: 1 },
    ).lean(),
  ]);

  return months.map((m, index) => {
    const end = ends[index];
    const laterEntries = entries.filter((e) => e.date > end).reduce((sum, e) => sum + e.amount, 0);
    const laterExpenses = expenses
      .filter((e) => e.transactionDate != null && e.transactionDate > end)
      .reduce((sum, e) => sum + (e.realAmount ?? 0), 0);
    return {
      month: monthNames[m.month],
      monthNumber: m.month,
      year: m.year,
      balance: roundToCents(currentBalance - laterEntries + laterExpenses),
    };
  });
};
