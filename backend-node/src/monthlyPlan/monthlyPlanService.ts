import { CategoryBudgetModel } from '../categoryBudget/categoryBudgetModel';
import { OverviewParams } from '../overview/overview';
import { SavingEntryModel } from '../savingEntry/savingEntryModel';
import { getMonthRange } from '../utils/dateUtils';
import { LastMonthSavingDto } from './monthlyPlanDTO';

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

  const formattedBudgets: LastMonthSavingDto[] = budgets.map((b) => ({
    _id: b._id.toString(),
    categoryId: b.categoryId.toString(),
    amount: b.budgetAmount,
  }));

  const formattedSavings: LastMonthSavingDto[] = savingStats.map((s) => ({
    projectId: s._id.toString(),
    amount: s.amount,
  }));

  const result: LastMonthSavingDto[] = [...formattedBudgets, ...formattedSavings];
  return result;
};
