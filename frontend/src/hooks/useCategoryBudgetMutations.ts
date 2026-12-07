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

export function useUpdateCategoryBudget() {
  const {
    mutate: updateCategoryBudget,
    loading,
    error,
  } = useMutation(categoryBudgetDataSource.updateCategoryBudget);
  return { updateCategoryBudget, loading, error };
}

export function useDeleteCategoryBudget() {
  const {
    mutate: deleteCategoryBudget,
    loading,
    error,
  } = useMutation(categoryBudgetDataSource.deleteCategoryBudget);
  return { deleteCategoryBudget, loading, error };
}
