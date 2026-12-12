import { useCallback } from 'react';
import * as overviewDataSource from '../data/overviewDataSource';
import type { MonthStats, OverviewData } from '../models/overview';
import { useQuery } from './useQuery';

const EMPTY_OVERVIEW: OverviewData = {
  stats: {
    income: 0,
    expenses: 0,
    savings: 0,
    provisions: 0,
    spentFromSavings: 0,
    budget: 0,
  },
  previousStats: { income: 0, expenses: 0, savings: 0, provisions: 0 },
  savingsHistory: [],
  evolution: [],
  monthlyComparison: {
    comparison: [],
    spentByNames: [],
  },
  spentFromSavingsDetail: [],
};

export function useMensualStats(month: number, year: number, refreshKey?: number) {
  const fetchStats = useCallback(() => overviewDataSource.getStats(year, month), [month, year]);
  const {
    data: overviewData,
    loading,
    error,
  } = useQuery(fetchStats, { initialData: EMPTY_OVERVIEW, refreshKey });
  return { overviewData, loading, error };
}

const EMPTY_TOTALS: MonthStats = {
  income: 0,
  expenses: 0,
  savings: 0,
  provisions: 0,
  expensesByCategory: [],
};

/** Totales del mes sin el resto del resumen: lo que usa el plan mensual. */
export function useMonthTotals(month: number, year: number, refreshKey?: number) {
  const fetchTotals = useCallback(
    (signal: AbortSignal) => overviewDataSource.getMonthTotals(year, month, signal),
    [month, year]
  );
  const {
    data: monthTotals,
    loading,
    error,
  } = useQuery(fetchTotals, { initialData: EMPTY_TOTALS, refreshKey });
  return { monthTotals, loading, error };
}
