import { OverviewData, Stats } from './overview';
import { roundToCents } from '../savingProject/projectBalance';
import {
  getTotalMonthlyIncome,
  getTotalMonthlyExpense,
  getMonthlyContributions,
  getSpentFromSavings,
  getTotalMonthlyBudget,
  getAnualIncomesAndExpenses,
  getMonthlyExpenseComparison,
  getMonthStats,
  getPreviousMonthTotals,
  getSavingsBalanceHistory,
} from './overviewService';
import { Request, Response } from 'express';
import { getCurrentUser } from '../middlewares/authMiddleware';
import { PeriodQuery } from '../validation/common';

type PeriodRequest = Request<object, unknown, unknown, Record<keyof PeriodQuery, string>>;

const periodParams = (req: PeriodRequest) => ({
  month: Number(req.query.month),
  year: Number(req.query.year),
  user: getCurrentUser(req),
});

/** Solo los totales del mes y sus gastos por categoría, sin evolución ni comparativas. */
export const getMonthStatsHandler = async (req: PeriodRequest, res: Response) => {
  res.json(await getMonthStats(periodParams(req)));
};

export const getStats = async (req: PeriodRequest, res: Response) => {
  const overviewParams = periodParams(req);

  const [
    incomes,
    expenses,
    contributions,
    spentFromSavingsDetail,
    budget,
    evolution,
    monthlyComparison,
    previousStats,
    savingsHistory,
  ] = await Promise.all([
    getTotalMonthlyIncome(overviewParams),
    getTotalMonthlyExpense(overviewParams),
    getMonthlyContributions(overviewParams),
    getSpentFromSavings(overviewParams),
    getTotalMonthlyBudget(overviewParams),
    getAnualIncomesAndExpenses(overviewParams),
    getMonthlyExpenseComparison(overviewParams),
    getPreviousMonthTotals(overviewParams),
    getSavingsBalanceHistory(overviewParams),
  ]);

  const stats: Stats = {
    income: incomes,
    expenses: expenses,
    savings: contributions.savings,
    provisions: contributions.provisions,
    spentFromSavings: roundToCents(
      spentFromSavingsDetail.reduce((sum, line) => sum + line.amount, 0),
    ),
    budget: budget,
  };

  const overviewData: OverviewData = {
    stats,
    previousStats,
    savingsHistory,
    evolution,
    monthlyComparison,
    spentFromSavingsDetail,
  };

  res.json(overviewData);
};
