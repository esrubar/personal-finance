import { useCallback } from 'react';
import * as expenseDataSource from '../data/expenseDataSource';
import type { Expense } from '../models/expense';
import type { FilteredExpenseParams } from '../models/filteredExpenseParams.ts';
import { usePaginatedList } from './usePaginatedList.ts';
import { useQuery } from './useQuery';

export function useExpenses(params: FilteredExpenseParams, refreshKey?: number) {
  const {
    data: expenses,
    loading,
    error,
  } = usePaginatedList(expenseDataSource.getExpenses, params, refreshKey);
  return { expenses, loading, error };
}

export function useExpense(id: string) {
  const fetchExpense = useCallback(() => expenseDataSource.getExpense(id), [id]);
  const {
    data: expense,
    loading,
    error,
  } = useQuery<Expense | null>(fetchExpense, { initialData: null, enabled: !!id });
  return { expense, loading, error };
}

export function useExpensesByDescription(description: string) {
  const fetchExpenses = useCallback(
    () => expenseDataSource.getExpensesByDescription(description),
    [description]
  );
  const {
    data: expenses,
    loading,
    error,
  } = useQuery<Expense[] | null>(fetchExpenses, { initialData: null, enabled: !!description });
  return { expenses, loading, error };
}

export function useExpensesByCategory(categoryId: string) {
  const fetchExpenses = useCallback(
    () => expenseDataSource.getExpensesByCategory(categoryId),
    [categoryId]
  );
  const {
    data: expenses,
    loading,
    error,
  } = useQuery<Expense[] | undefined>(fetchExpenses, { initialData: [], enabled: !!categoryId });
  return { expenses, loading, error };
}
