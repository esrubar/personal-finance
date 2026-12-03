import * as categoryDataSource from '../data/categoryDataSource';
import type { Category } from '../models/category';
import { useQuery } from './useQuery';

export function useCategories(refreshKey?: number) {
  const {
    data: categories,
    loading,
    error,
  } = useQuery<Category[]>(categoryDataSource.getCategories, { initialData: [], refreshKey });
  return { categories, loading, error };
}

export function useEnabledCategories(refreshKey?: number) {
  const {
    data: categories,
    loading,
    error,
  } = useQuery<Category[]>(categoryDataSource.getEnabledCategories, {
    initialData: [],
    refreshKey,
  });
  return { categories, loading, error };
}
