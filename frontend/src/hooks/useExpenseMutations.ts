import * as expenseDataSource from '../data/expenseDataSource';
import { useMutation } from './useMutation';

export function useCreateExpense() {
  const { mutate: createExpense, loading, error } = useMutation(expenseDataSource.createExpense);
  return { createExpense, loading, error };
}

export function useCreateExpenses() {
  const { mutate: createExpenses, loading, error } = useMutation(expenseDataSource.createExpenses);
  return { createExpenses, loading, error };
}

export function useUpdateExpense() {
  const { mutate: updateExpense, loading, error } = useMutation(expenseDataSource.updateExpense);
  return { updateExpense, loading, error };
}

export function useDeleteExpense() {
  const { mutate: deleteExpense, loading, error } = useMutation(expenseDataSource.deleteExpense);
  return { deleteExpense, loading, error };
}
