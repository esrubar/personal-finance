import * as incomeDataSource from '../data/incomeDataSource';
import type { FilteredIncomeParams } from '../models/filteredIncomeParams.ts';
import { usePaginatedList } from './usePaginatedList.ts';

export function useIncomes(params: FilteredIncomeParams, refreshKey?: number) {
  const {
    data: incomes,
    loading,
    error,
  } = usePaginatedList(incomeDataSource.getIncomes, params, refreshKey);
  return { incomes, loading, error };
}
