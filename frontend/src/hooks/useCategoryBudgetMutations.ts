import * as categoryBudgetDataSource from '../data/categoryBudgetDataSource.ts';
import { useMutation } from './useMutation';

export function useCreateCategoryBudget() {
  const {
    mutate: createCategoryBudget,
    loading,
    error,
  } = useMutation(categoryBudgetDataSource.createCategoryBudget);
  return { createCategoryBudget, loading, error };
}
