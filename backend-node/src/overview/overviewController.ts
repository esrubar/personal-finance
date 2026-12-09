import { Stats } from './overview';
import {
  getTotalMonthlyIncome,
  getTotalMonthlyExpense,
  getTotalMonthlySavingEntry,
  getTotalMonthlyBudget,
  getAnualIncomesAndExpenses,
  getMonthlyExpenseComparison,
} from './overviewService';
import { Request, Response } from 'express';
import { getUserName } from '../middlewares/authMiddleware';
import { PeriodQuery } from '../validation/common';

export const getStats = async (
  req: Request<object, unknown, unknown, Record<keyof PeriodQuery, string>>,
  res: Response,
) => {
  const overviewParams = {
    month: Number(req.query.month),
    year: Number(req.query.year),
    userName: getUserName(req),
  };

  const [incomes, expenses, savings, budget, evolution, monthlyComparison] = await Promise.all([
    getTotalMonthlyIncome(overviewParams),
    getTotalMonthlyExpense(overviewParams),
    getTotalMonthlySavingEntry(overviewParams),
    getTotalMonthlyBudget(overviewParams),
    getAnualIncomesAndExpenses(overviewParams),
    getMonthlyExpenseComparison(overviewParams),
  ]);

  const stats: Stats = {
    income: incomes,
    expenses: expenses,
    savings: savings,
    budget: budget,
  };

  const overviewData = {
    stats,
    evolution,
    monthlyComparison,
  };

  res.json(overviewData);
};
