import { useCallback } from 'react';
import * as overviewDataSource from '../data/overviewDataSource';
import type { OverviewData } from '../models/overview';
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
