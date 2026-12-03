import * as categoryBudgetDataSource from '../data/categoryBudgetDataSource.ts';
import type { CategoryBudget } from '../models/categoryBudget.ts';
import { useQuery } from './useQuery';

export function useAllCategoryBudgets(refreshKey?: number) {
  const {
    data: categoryBudgets,
    loading,
    error,
  } = useQuery<CategoryBudget[]>(categoryBudgetDataSource.getAllCategoryBudgets, {
    initialData: [],
    refreshKey,
  });
  return { categoryBudgets, loading, error };
}
